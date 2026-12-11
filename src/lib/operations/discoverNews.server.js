import {
  deduplicateDiscoveredArticles,
  isPublicArticleUrl,
  isRelevantNews,
  normalizeArticleUrl,
  parseGdeltArticles,
} from "../news-discovery";
import { crawlArticleUrls } from "./crawlArticleContentFromApify.server";
import { searchNewsWithApify } from "./fetchNewsFromApify.server";

const MAX_KEYWORDS = 10;
const MAX_ARTICLES = 10;
const MIN_ARTICLE_LENGTH = 200;

const SCOPE_QUERIES = {
  hospital: '("RSUP H. Adam Malik" OR "RSUP Adam Malik" OR "RS Adam Malik")',
  sumut: '("Sumatera Utara" OR Sumut OR Medan) AND (kesehatan OR "rumah sakit" OR pelayanan)',
  national: '(kesehatan OR "rumah sakit" OR "pelayanan kesehatan" OR rumahsakit)',
};

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : value;
}

function formatGdeltDate(value, endOfDay = false) {
  if (!value) return "";
  return `${value.replace(/-/g, "")}${endOfDay ? "235959" : "000000"}`;
}

function quoteTerm(value) {
  return `"${String(value).replace(/["\\]/g, " ").trim()}"`;
}

function buildQuery(keywords, scope) {
  const keywordQuery = `(${keywords.map(quoteTerm).join(" OR ")})`;
  const scopeQuery = SCOPE_QUERIES[scope];
  return scope === "hospital"
    ? `(${keywordQuery} OR ${scopeQuery})`
    : `${keywordQuery} AND ${scopeQuery}`;
}

async function fetchWithTimeout(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      headers: { "User-Agent": "SIKOM-NewsDiscovery/1.0", Accept: "application/json, application/rss+xml, text/xml" },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function discoverWithGdelt(keywords, scope, dateFrom, dateTo) {
  const url = new URL("https://api.gdeltproject.org/api/v2/doc/doc");
  url.searchParams.set("query", buildQuery(keywords, scope));
  url.searchParams.set("mode", "ArtList");
  url.searchParams.set("format", "json");
  url.searchParams.set("maxrecords", "75");
  url.searchParams.set("sort", "Hybrid");
  if (dateFrom) url.searchParams.set("startdatetime", formatGdeltDate(dateFrom));
  if (dateTo) url.searchParams.set("enddatetime", formatGdeltDate(dateTo, true));

  const response = await fetchWithTimeout(url);
  if (!response.ok) throw new Error(`GDELT merespons HTTP ${response.status}`);
  const payload = await response.json();
  if (payload?.error) throw new Error(String(payload.error).slice(0, 200));
  return parseGdeltArticles(payload, keywords);
}

async function discoverWithApify(keywords, dateFrom, dateTo, maxArticles) {
  const maxPerQuery = Math.max(1, Math.ceil(maxArticles / keywords.length));
  const result = await searchNewsWithApify({ keywords, dateFrom, dateTo, maxPerQuery });
  return result.articles.map(article => ({
    ...article,
    sourceUrl: `https://${articleHost(article.url)}/`,
    discoveredAt: null,
  }));
}

function articleHost(value) {
  try {
    return new URL(value).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function withinDateRange(value, dateFrom, dateTo) {
  if (!value) return false;
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return false;
  if (dateFrom && timestamp < new Date(`${dateFrom}T00:00:00.000Z`).getTime()) return false;
  if (dateTo && timestamp > new Date(`${dateTo}T23:59:59.999Z`).getTime()) return false;
  return true;
}

function dateOnly(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

async function resolveMediaSources(articles, base44) {
  const existingSources = await base44.entities.MediaSource.list("nama_media", 1000);
  const sourceByHost = new Map();
  for (const source of existingSources || []) {
    const host = articleHost(source.url);
    if (host) sourceByHost.set(host, source);
  }

  const unknownHosts = [...new Set(articles
    .map(article => articleHost(article.sourceUrl || article.url))
    .filter(host => host && !sourceByHost.has(host)))];
  const errors = [];
  let added = 0;
  if (unknownHosts.length === 0) return { sourceByHost, added, errors };

  const { data: isAdmin, error: roleError } = await base44.supabase.rpc("has_role", {
    _user_id: base44.userId,
    _role: "admin",
  });
  if (roleError) {
    errors.push(`Tidak dapat memeriksa hak admin: ${roleError.message}`);
    return { sourceByHost, added, errors };
  }
  if (!isAdmin) {
    errors.push("Sumber baru tidak didaftarkan karena penambahan sumber hanya tersedia untuk admin.");
    return { sourceByHost, added, errors };
  }

  for (const host of unknownHosts) {
    const candidate = articles.find(article => articleHost(article.sourceUrl || article.url) === host);
    const name = String(candidate?.mediaName || host).slice(0, 200);
    try {
      const source = await base44.entities.MediaSource.create({
        nama_media: name,
        tipe_media: "Media Online",
        url: `https://${host}`,
        status: "Active",
        sync_status: "Never",
        is_demo: false,
      });
      sourceByHost.set(host, source);
      added += 1;
    } catch (error) {
      errors.push(`${host}: ${error.message}`);
    }
  }
  return { sourceByHost, added, errors };
}

function articleStatus(candidate, status, reason = "", id = undefined) {
  return {
    title: candidate.title,
    mediaName: candidate.mediaName || articleHost(candidate.url),
    url: candidate.url,
    provider: candidate.providers?.join(", ") || candidate.provider,
    status,
    ...(reason ? { reason: String(reason).slice(0, 240) } : {}),
    ...(id ? { id } : {}),
  };
}

export default async function discoverNews(req, base44) {
  try {
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const rawKeywords = Array.isArray(body?.keywords) ? body.keywords : [];
    const keywords = [...new Set(rawKeywords
      .filter(value => typeof value === "string")
      .map(value => value.trim())
      .filter(Boolean))];
    if (keywords.length === 0) {
      return Response.json({ error: "Tambahkan minimal satu kata kunci pencarian." }, { status: 400 });
    }
    if (keywords.length > MAX_KEYWORDS) {
      return Response.json({ error: `Maksimal ${MAX_KEYWORDS} kata kunci per pencarian.` }, { status: 400 });
    }
    if (keywords.some(keyword => keyword.length > 120)) {
      return Response.json({ error: "Kata kunci tidak boleh lebih dari 120 karakter." }, { status: 400 });
    }

    const scope = ["hospital", "sumut", "national"].includes(body.scope) ? body.scope : "hospital";
    const dateFrom = body.dateFrom ? validDate(body.dateFrom) : null;
    const dateTo = body.dateTo ? validDate(body.dateTo) : null;
    if ((body.dateFrom && !dateFrom) || (body.dateTo && !dateTo)) {
      return Response.json({ error: "Format rentang tanggal tidak valid." }, { status: 400 });
    }
    if (dateFrom && dateTo && dateFrom > dateTo) {
      return Response.json({ error: "Tanggal awal tidak boleh melewati tanggal akhir." }, { status: 400 });
    }
    const maxArticles = Math.min(Math.max(Number(body.maxArticles) || MAX_ARTICLES, 1), MAX_ARTICLES);

    const providerResults = await Promise.allSettled([
      discoverWithGdelt(keywords, scope, dateFrom, dateTo),
      discoverWithApify(keywords, dateFrom, dateTo, maxArticles),
    ]);
    const providers = providerResults.map((result, index) => {
      const name = index === 0 ? "GDELT" : "Apify Google News";
      if (result.status === "rejected") {
        return { name, status: "failed", found: 0, error: result.reason?.message || "Provider tidak dapat diakses." };
      }
      return { name, status: "completed", found: result.value.length };
    });
    const successfulProviders = providerResults.filter(result => result.status === "fulfilled");
    if (successfulProviders.length === 0) {
      return Response.json({
        error: "Semua provider pencarian gagal. Tidak ada artikel yang disimpan.",
        providers,
        articles: [],
        found: 0,
        created: 0,
        skipped: 0,
        failed: 0,
      }, { status: 502 });
    }

    const articlesByProvider = successfulProviders.map(result => result.value);
    const interleavedArticles = [];
    for (let index = 0; articlesByProvider.some(articles => index < articles.length); index += 1) {
      for (const articles of articlesByProvider) {
        if (articles[index]) interleavedArticles.push(articles[index]);
      }
    }
    const discovered = deduplicateDiscoveredArticles(interleavedArticles)
      .filter(article => isPublicArticleUrl(article.url));
    const existing = await base44.entities.NewsArticle.list("-tanggal", 1000);
    const existingByUrl = new Map();
    for (const article of existing || []) {
      const normalizedUrl = normalizeArticleUrl(article.url);
      if (normalizedUrl) existingByUrl.set(normalizedUrl, article);
    }

    const statuses = [];
    const candidates = [];
    for (const article of discovered) {
      if (article.discoveredAt && !withinDateRange(article.discoveredAt, dateFrom, dateTo)) {
        statuses.push(articleStatus(article, "out_of_range", "Tanggal penemuan berada di luar rentang pencarian."));
        continue;
      }
      const existingArticle = existingByUrl.get(normalizeArticleUrl(article.url));
      if (existingArticle) {
        statuses.push(articleStatus(article, "duplicate", "Artikel sudah ada di database.", existingArticle.id));
      } else {
        candidates.push(article);
      }
    }

    const crawlCandidates = candidates.slice(0, maxArticles);
    for (const article of candidates.slice(maxArticles)) {
      statuses.push(articleStatus(article, "not_crawled", `Batas ${maxArticles} artikel per pencarian tercapai.`));
    }

    let crawledItems = [];
    let crawlError = "";
    if (crawlCandidates.length > 0) {
      try {
        crawledItems = await crawlArticleUrls(crawlCandidates.map(article => article.url));
      } catch (error) {
        crawlError = error.message || "Crawling tidak dapat dijalankan.";
      }
    }

    const extractedArticles = [];
    for (let index = 0; index < crawlCandidates.length; index += 1) {
      const candidate = crawlCandidates[index];
      const normalizedCandidateUrl = normalizeArticleUrl(candidate.url);
      const item = crawledItems.find(result => result.url === normalizedCandidateUrl);
      if (crawlError || !item?.text || item.text.length < MIN_ARTICLE_LENGTH) {
        statuses.push(articleStatus(candidate, "failed", crawlError || "Isi artikel tidak berhasil diekstrak."));
        continue;
      }

      const articleUrl = normalizeArticleUrl(item.canonicalUrl || item.url || candidate.url);
      if (!isPublicArticleUrl(articleUrl)) {
        statuses.push(articleStatus(candidate, "failed", "URL kanonis bukan website publik yang valid."));
        continue;
      }
      const publishedAt = dateOnly(item.publishedAt) || dateOnly(candidate.publishedAt);
      if (!publishedAt || !withinDateRange(publishedAt, dateFrom, dateTo)) {
        statuses.push(articleStatus(candidate, "failed", "Tanggal publikasi tidak tersedia atau di luar rentang pencarian."));
        continue;
      }

      const title = String(item.title || candidate.title).trim().slice(0, 500);
      const content = String(item.text).trim().slice(0, 15000);
      const mediaName = String(candidate.mediaName || articleHost(articleUrl)).slice(0, 200);
      if (!isRelevantNews({ title, summary: candidate.summary, content, mediaName }, keywords, scope)) {
        statuses.push(articleStatus(candidate, "irrelevant", "Konten tidak memenuhi filter relevansi."));
        continue;
      }

      const normalizedUrl = normalizeArticleUrl(articleUrl);
      if (existingByUrl.has(normalizedUrl)) {
        statuses.push(articleStatus({ ...candidate, url: normalizedUrl }, "duplicate", "URL kanonis sudah ada di database.", existingByUrl.get(normalizedUrl).id));
        continue;
      }

      const sourceHost = articleHost(candidate.sourceUrl || articleUrl);
      extractedArticles.push({
        candidate,
        normalizedUrl,
        sourceHost,
        data: {
          judul: title,
          url: normalizedUrl,
          tanggal: publishedAt,
          isi: content,
          media_name: mediaName,
          media_source_id: null,
          kata_kunci: candidate.keywords,
          is_demo: false,
        },
      });
      existingByUrl.set(normalizedUrl, { id: "" });
    }

    let sourceRegistration = { sourceByHost: new Map(), added: 0, errors: [] };
    if (extractedArticles.length > 0) {
      try {
        sourceRegistration = await resolveMediaSources(extractedArticles.map(article => ({
          mediaName: article.data.media_name,
          sourceUrl: article.candidate.sourceUrl || article.data.url,
          url: article.data.url,
        })), base44);
        for (const article of extractedArticles) {
          const source = sourceRegistration.sourceByHost.get(article.sourceHost);
          if (source) article.data.media_source_id = source.id;
        }
      } catch (error) {
        sourceRegistration.errors.push(`Sumber media: ${error.message}`);
      }
    }

    let createdRows = [];
    if (extractedArticles.length > 0) {
      createdRows = await base44.entities.NewsArticle.bulkCreate(extractedArticles.map(article => article.data));
      const savedByUrl = new Map((createdRows || []).map(article => [normalizeArticleUrl(article.url), article]));
      for (const article of extractedArticles) {
        const saved = savedByUrl.get(article.normalizedUrl);
        statuses.push(articleStatus({ ...article.candidate, url: article.normalizedUrl }, "saved", "Isi artikel berhasil diekstrak dan disimpan.", saved?.id));
      }
    }

    const failed = statuses.filter(article => article.status === "failed").length;
    const skipped = statuses.filter(article => article.status === "duplicate").length;
    const irrelevant = statuses.filter(article => article.status === "irrelevant").length;
    const outOfRange = statuses.filter(article => article.status === "out_of_range").length;
    return Response.json({
      providers,
      found: discovered.length,
      crawled: crawlCandidates.length,
      created: createdRows.length,
      skipped,
      failed,
      irrelevant,
      outOfRange,
      sourcesAdded: sourceRegistration.added,
      sourceRegistrationErrors: sourceRegistration.errors,
      articles: statuses,
    });
  } catch (error) {
    return Response.json({ error: error.message || "Pencarian berita gagal." }, { status: 500 });
  }
}
