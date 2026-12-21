import { isPublicArticleUrl, normalizeArticleUrl } from "../news-discovery";
import { fetchPublicUrl, validatePublicUrl } from "../server-url-safety.server";

const MAX_CRAWL_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_CRAWL_URLS = 10;
const MAX_CRAWL_CONCURRENCY = 3;
const MIN_ARTICLE_LENGTH = 200;
const CRAWL_TIMEOUT_MS = 12000;

function decodeHtmlEntities(value) {
  return String(value || "").replace(
    /&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,
    (entity, code) => {
      if (code[0] !== "#") {
        return (
          {
            amp: "&",
            lt: "<",
            gt: ">",
            quot: '"',
            apos: "'",
            nbsp: " ",
          }[code.toLowerCase()] || entity
        );
      }
      const number =
        code[1].toLowerCase() === "x"
          ? Number.parseInt(code.slice(2), 16)
          : Number.parseInt(code.slice(1), 10);
      return number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : "\uFFFD";
    },
  );
}

function attributesFromTag(tag) {
  const attributes = {};
  const pattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let match;
  while ((match = pattern.exec(tag))) {
    const name = match[1].toLowerCase();
    if (name.startsWith("<") || name === "link" || name === "meta" || name === "script") continue;
    attributes[name] = decodeHtmlEntities(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return attributes;
}

function textFromHtml(value) {
  return decodeHtmlEntities(
    String(value || "")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
      .replace(
        /<(?:br|\/p|\/div|\/li|\/h[1-6]|\/section|\/article|\/main|\/blockquote)\b[^>]*>/gi,
        "\n",
      )
      .replace(/<[^>]*>/g, " "),
  )
    .replace(/\u00a0/g, " ")
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}

function findElementBlocks(html, targetTags) {
  const cleanHtml = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
  const blocks = Object.fromEntries([...targetTags].map((tag) => [tag, []]));
  const openElements = [];
  const tagPattern = /<\/?([a-z][\w:-]*)\b[^>]*>/gi;
  let match;

  while ((match = tagPattern.exec(cleanHtml))) {
    const tag = match[1].toLowerCase();
    if (!targetTags.has(tag)) continue;
    if (match[0][1] !== "/") {
      if (!/\/\s*>$/.test(match[0])) {
        openElements.push({ tag, contentStart: tagPattern.lastIndex });
      }
      continue;
    }

    let openIndex = -1;
    for (let index = openElements.length - 1; index >= 0; index -= 1) {
      if (openElements[index].tag === tag) {
        openIndex = index;
        break;
      }
    }
    if (openIndex < 0) continue;
    const element = openElements[openIndex];
    blocks[tag].push(cleanHtml.slice(element.contentStart, match.index));
    openElements.splice(openIndex);
  }

  return blocks;
}

function extractJsonLd(html) {
  const bodies = [];
  let title = "";
  let publishedAt = null;
  const collect = (value) => {
    if (Array.isArray(value)) {
      value.forEach(collect);
      return;
    }
    if (!value || typeof value !== "object") return;
    if (typeof value.articleBody === "string") bodies.push(textFromHtml(value.articleBody));
    if (!title && typeof value.headline === "string") title = value.headline.trim();
    if (!publishedAt && typeof value.datePublished === "string") {
      publishedAt = value.datePublished;
    }
    Object.values(value).forEach(collect);
  };

  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attributes = attributesFromTag(match[1]);
    if (String(attributes.type || "").toLowerCase() !== "application/ld+json") continue;
    try {
      collect(JSON.parse(match[2].trim()));
    } catch {
      continue;
    }
  }

  return { bodies: bodies.filter(Boolean), title, publishedAt };
}

function metadataFromHtml(html, finalUrl) {
  const meta = new Map();
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attributes = attributesFromTag(match[0]);
    const key = String(attributes.property || attributes.name || "").toLowerCase();
    if (key && attributes.content) meta.set(key, attributes.content.trim());
  }

  let canonicalUrl = "";
  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const attributes = attributesFromTag(match[0]);
    if (
      String(attributes.rel || "")
        .toLowerCase()
        .split(/\s+/)
        .includes("canonical")
    ) {
      canonicalUrl = attributes.href || "";
      break;
    }
  }

  const summary =
    meta.get("og:description") || meta.get("twitter:description") || meta.get("description") || "";
  const title =
    meta.get("og:title") ||
    meta.get("twitter:title") ||
    textFromHtml((html.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i) || [])[1]) ||
    "";
  const publishedAt =
    meta.get("article:published_time") ||
    meta.get("datepublished") ||
    meta.get("date") ||
    meta.get("pubdate") ||
    null;

  let resolvedCanonical = finalUrl;
  if (canonicalUrl || meta.get("og:url")) {
    try {
      resolvedCanonical = new URL(canonicalUrl || meta.get("og:url"), finalUrl).toString();
    } catch {
      resolvedCanonical = "";
    }
  }

  return {
    canonicalUrl: normalizeArticleUrl(resolvedCanonical),
    publishedAt,
    summary: textFromHtml(summary).slice(0, 2000),
    title: textFromHtml(title).slice(0, 500),
  };
}

function extractArticle(html, finalUrl) {
  const jsonLd = extractJsonLd(html);
  const metadata = metadataFromHtml(html, finalUrl);
  const elements = findElementBlocks(html, new Set(["article", "main", "p"]));
  const paragraphText = [
    ...new Set(elements.p.map(textFromHtml).filter((text) => text.length >= 40)),
  ].join("\n");
  const candidates = [
    ...jsonLd.bodies,
    ...elements.article.map(textFromHtml),
    ...elements.main.map(textFromHtml),
    paragraphText,
  ].filter(Boolean);
  const text = candidates.find((candidate) => candidate.length >= MIN_ARTICLE_LENGTH);

  return {
    canonicalUrl: metadata.canonicalUrl || normalizeArticleUrl(finalUrl),
    title: jsonLd.title || metadata.title,
    publishedAt: jsonLd.publishedAt || metadata.publishedAt,
    text: text || "",
    summary: !text ? metadata.summary : "",
    status: text ? "extracted" : metadata.summary ? "summary_only" : "extraction_failed",
    error:
      !text && !metadata.summary
        ? candidates.length
          ? "Teks artikel yang ditemukan terlalu pendek untuk dianggap sebagai isi lengkap."
          : "Isi artikel tidak ditemukan pada halaman."
        : "",
  };
}

function statusForHttpResponse(response) {
  if (response.status === 403) return "access_denied";
  if (response.status === 429) return "rate_limited";
  if (response.status >= 500) return "upstream_error";
  return "extraction_failed";
}

function errorResult(requestedUrl, error) {
  const message = String(error?.message || "");
  const timedOut = error?.name === "AbortError" || /timeout|melewati batas waktu/i.test(message);
  const tooLarge = /ukuran respons melebihi batas/i.test(message);
  return {
    requestedUrl,
    url: requestedUrl,
    canonicalUrl: requestedUrl,
    title: "",
    text: "",
    summary: "",
    status: timedOut ? "timeout" : tooLarge ? "too_large" : "extraction_failed",
    error: timedOut
      ? "Permintaan ke situs melewati batas waktu."
      : tooLarge
        ? "Respons halaman melebihi batas ukuran."
        : /non-publik|jaringan privat|redirect|dns lookup|hostname url/i.test(message)
          ? "URL atau redirect ditolak validasi keamanan."
          : message.slice(0, 200) || "Halaman gagal diambil atau diekstrak.",
  };
}

async function crawlOneUrl(requestedUrl, options) {
  let finalUrl = requestedUrl;
  try {
    const response = await options.fetchPublicUrlImpl(requestedUrl, {
      method: "GET",
      timeoutMs: options.timeoutMs,
      maxResponseBytes: options.maxResponseBytes,
      maxRedirects: 5,
      headers: {
        "User-Agent": "SIMHUM-NewsExtractor/1.0",
        Accept: "text/html,application/xhtml+xml",
      },
      onFinalUrl: (url) => {
        finalUrl = normalizeArticleUrl(url) || requestedUrl;
      },
    });

    if (!response.ok) {
      return {
        ...errorResult(requestedUrl, new Error(`HTTP ${response.status}`)),
        status: statusForHttpResponse(response),
        error:
          response.status === 403
            ? "Situs menolak akses (HTTP 403)."
            : response.status === 429
              ? "Situs membatasi permintaan (HTTP 429); coba lagi nanti."
              : response.status >= 500
                ? `Situs mengalami gangguan (HTTP ${response.status}).`
                : `Situs mengembalikan HTTP ${response.status}.`,
      };
    }

    const contentType = String(response.headers.get("content-type") || "").toLowerCase();
    if (contentType && !/(text\/html|application\/xhtml\+xml)/i.test(contentType)) {
      return {
        ...errorResult(requestedUrl, new Error("Jenis konten bukan HTML.")),
        error: "Situs tidak mengembalikan dokumen HTML.",
      };
    }

    const extracted = extractArticle(await response.text(), finalUrl);
    const canonicalUrl = normalizeArticleUrl(extracted.canonicalUrl || finalUrl);
    if (!canonicalUrl || !isPublicArticleUrl(canonicalUrl)) {
      return {
        ...errorResult(requestedUrl, new Error("URL kanonis bukan website publik.")),
        error: "URL kanonis bukan website publik yang valid.",
      };
    }
    if (canonicalUrl !== finalUrl) await validatePublicUrl(canonicalUrl);

    return {
      requestedUrl,
      url: finalUrl,
      canonicalUrl,
      ...extracted,
    };
  } catch (error) {
    return errorResult(requestedUrl, error);
  }
}

export async function crawlArticleUrls(
  urls,
  {
    timeoutMs = CRAWL_TIMEOUT_MS,
    maxResponseBytes = MAX_CRAWL_RESPONSE_BYTES,
    fetchPublicUrlImpl = fetchPublicUrl,
  } = {},
) {
  if (!Array.isArray(urls) || urls.length === 0 || urls.length > MAX_CRAWL_URLS) {
    throw new Error(`Jumlah URL crawling harus antara 1 dan ${MAX_CRAWL_URLS}`);
  }

  const normalizedUrls = urls.map(normalizeArticleUrl);
  if (normalizedUrls.some((url) => !url || !isPublicArticleUrl(url))) {
    throw new Error("URL artikel tidak valid atau bukan website publik");
  }

  const results = new Array(normalizedUrls.length);
  let nextIndex = 0;
  const workerCount = Math.min(MAX_CRAWL_CONCURRENCY, normalizedUrls.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (nextIndex < normalizedUrls.length) {
        const index = nextIndex;
        nextIndex += 1;
        results[index] = await crawlOneUrl(normalizedUrls[index], {
          timeoutMs,
          maxResponseBytes,
          fetchPublicUrlImpl,
        });
      }
    }),
  );
  return results;
}

export default async function (req, base44) {
  try {
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const articleId = String(body.article_id || "").trim();
    if (!articleId) {
      return Response.json({ error: "article_id wajib diisi" }, { status: 400 });
    }

    const article = await base44.entities.NewsArticle.get(articleId);
    if (!article || !article.url) {
      return Response.json(
        { error: "Artikel tidak ditemukan atau tidak memiliki URL" },
        { status: 404 },
      );
    }
    if (String(article.isi || "").trim()) {
      return Response.json({
        updated: false,
        status: "already_has_content",
        message: "Isi artikel sudah tersedia dan tidak ditimpa.",
      });
    }

    const [item] = await crawlArticleUrls([article.url]);
    if (item?.status === "summary_only") {
      return Response.json({
        updated: false,
        status: "summary_only",
        message: "Hanya ringkasan halaman yang ditemukan; isi artikel tidak disimpan.",
      });
    }
    if (item?.status !== "extracted" || !item.requestedUrl) {
      return Response.json({
        updated: false,
        status: item?.status || "extraction_failed",
        message: item?.error || "Isi artikel tidak berhasil diekstrak.",
      });
    }

    const isi = item.text.slice(0, 15000);
    const { data: updatedArticle, error: updateError } = await base44.supabase
      .from("news_articles")
      .update({ isi })
      .eq("id", articleId)
      .or('isi.is.null,isi.eq.""')
      .select("id,isi")
      .maybeSingle();
    if (updateError) throw new Error(`Isi artikel gagal disimpan: ${updateError.message}`);
    if (!updatedArticle || updatedArticle.id !== articleId || updatedArticle.isi !== isi) {
      const currentArticle = await base44.entities.NewsArticle.get(articleId);
      if (String(currentArticle?.isi || "").trim()) {
        return Response.json({
          updated: false,
          status: "already_has_content",
          message: "Isi artikel telah tersedia; hasil crawling tidak menimpa isi tersebut.",
        });
      }
      return Response.json(
        { error: "Isi artikel tidak diperbarui; hasil update tidak dapat diverifikasi." },
        { status: 409 },
      );
    }

    return Response.json({
      updated: true,
      status: "saved",
      chars: isi.length,
      title: String(item.title || article.judul || "").slice(0, 200),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
