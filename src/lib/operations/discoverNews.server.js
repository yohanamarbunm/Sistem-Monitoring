import {
  assessInstitutionalRelevance,
  deduplicateDiscoveredArticles,
  isPublicArticleUrl,
  isRelevantNews,
  normalizeArticleUrl,
  normalizePublicationDate,
  parseGdeltArticles,
} from "../news-discovery";
import { crawlArticleUrls } from "./crawlArticleContentFromApify.server";
import { resumeNewsWithApify, searchNewsWithApify } from "./apifyNewsProvider.server.js";

const MAX_KEYWORDS = 50;
const MAX_ARTICLES = 10;
const MIN_ARTICLE_LENGTH = 200;
const DEDUP_PAGE_SIZE = 1000;
const MAX_DEDUP_SCAN_ROWS = 50000;
const CRAWL_FAILURE_STATUSES = new Set([
  "access_denied",
  "rate_limited",
  "upstream_error",
  "timeout",
  "too_large",
  "extraction_failed",
]);
const RETRYABLE_CRAWL_STATUSES = new Set([
  ...CRAWL_FAILURE_STATUSES,
  "failed",
  "waiting_for_configuration",
  "summary_only",
]);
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

export function buildQuery(keywords, scope) {
  const keywordQuery = `(${keywords.map(quoteTerm).join(" OR ")})`;
  const scopeQuery = SCOPE_QUERIES[scope];
  return scope === "hospital"
    ? `(${keywordQuery} OR ${scopeQuery})`
    : `${keywordQuery} AND ${scopeQuery}`;
}

async function fetchWithTimeout(url, timeoutMs = 12000) {
  const { fetchPublicUrl } = await import("../server-url-safety.server");
  return fetchPublicUrl(url, {
    timeoutMs,
    headers: {
      "User-Agent": "SIKOM-NewsDiscovery/1.0",
      Accept: "application/json, application/rss+xml, text/xml",
    },
  });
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
  return { articles: parseGdeltArticles(payload, keywords), status: "completed" };
}

async function discoverWithApify(keywords, dateFrom, dateTo, maxPerQuery, resumeRuns) {
  const result = resumeRuns
    ? await resumeNewsWithApify({ resumeRuns, dateFrom, dateTo, maxPerQuery })
    : await searchNewsWithApify({ keywords, dateFrom, dateTo, maxPerQuery });
  const successfulRuns = result.runs.some(
    (run) => run.status === "SUCCEEDED" && run.datasetStatus === "fetched",
  );
  const isRunning = result.runs.some((run) => run.status === "RUNNING");
  const hasFailedRuns = result.runs.some(
    (run) => run.status !== "SUCCEEDED" || run.datasetStatus !== "fetched" || run.truncated,
  );
  const status =
    result.status ||
    (isRunning
      ? "running"
      : !successfulRuns && result.runs.length > 0
        ? result.runs.some((run) => ["POLL_ERROR", "STATUS_UNKNOWN", "READY"].includes(run.status))
          ? "unknown"
          : "failed"
        : hasFailedRuns
          ? "partial"
          : "completed");
  return {
    articles: result.articles.map((article) => ({
      ...article,
      sourceUrl: `https://${articleHost(article.url)}/`,
    })),
    runs: result.runs,
    truncated: result.truncated,
    status,
    error:
      result.error ||
      (status === "running"
        ? "Sebagian actor masih berjalan; hasil Apify belum lengkap."
        : status === "unknown"
          ? "Status sebagian actor tidak dapat diverifikasi; hasil Apify belum lengkap."
          : status === "partial"
            ? "Sebagian keyword gagal atau dataset terpotong; hasil Apify tidak lengkap."
            : status === "failed"
              ? "Semua keyword Apify gagal atau belum menghasilkan dataset."
              : ""),
  };
}

function articleHost(value) {
  try {
    return new URL(value).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function safeDisplayText(value, fallback, maxLength) {
  const text = String(value || "")
    .replace(/\p{Cc}/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
  return text || fallback;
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
  return normalizePublicationDate(value);
}

async function resolveMediaSources(articles, base44) {
  const existingSources = await base44.entities.MediaSource.list("nama_media", 1000);
  const sourceByHost = new Map();
  for (const source of existingSources || []) {
    if (source.tipe_media !== "Media Online" || source.status !== "Active") continue;
    const host = articleHost(source.url);
    if (host) sourceByHost.set(host, source);
  }

  const sourceCandidates = new Map();
  for (const article of articles) {
    const url = normalizeArticleUrl(article.url);
    if (!url || !isPublicArticleUrl(url)) continue;
    const host = articleHost(url);
    if (!host || sourceByHost.has(host) || sourceCandidates.has(host)) continue;
    sourceCandidates.set(host, {
      host,
      suggestedName: safeDisplayText(article.mediaName, host, 120),
    });
  }
  return { sourceByHost, sourceCandidates: [...sourceCandidates.values()] };
}

async function loadExistingArticleUrls(base44) {
  const existingByUrl = new Map();
  let offset = 0;

  while (true) {
    const { data, error } = await base44.supabase
      .from("news_articles")
      .select("id,url")
      .order("id", { ascending: true })
      .range(offset, offset + DEDUP_PAGE_SIZE - 1);
    if (error) throw new Error(`Pemeriksaan duplikasi gagal: ${error.message}`);

    const rows = data || [];
    for (const article of rows) {
      const normalizedUrl = normalizeArticleUrl(article.url);
      if (normalizedUrl) existingByUrl.set(normalizedUrl, article);
    }

    if (rows.length < DEDUP_PAGE_SIZE) return existingByUrl;
    offset += rows.length;
    if (offset >= MAX_DEDUP_SCAN_ROWS) {
      const { data: extraRows, error: pageError } = await base44.supabase
        .from("news_articles")
        .select("id,url")
        .order("id", { ascending: true })
        .range(offset, offset);
      if (pageError) throw new Error(`Pemeriksaan duplikasi gagal: ${pageError.message}`);
      if (extraRows?.length) {
        throw new Error(
          `Pemeriksaan duplikasi dihentikan setelah ${MAX_DEDUP_SCAN_ROWS} artikel; tidak ada artikel yang disimpan.`,
        );
      }
      return existingByUrl;
    }
  }
}

function articleStatus(candidate, status, reason = "", id = undefined, dates = {}) {
  const hasId =
    (typeof id === "string" && id.trim().length > 0) ||
    (typeof id === "number" && Number.isFinite(id));
  return {
    title: safeDisplayText(candidate.title, articleHost(candidate.url), 500),
    mediaName: safeDisplayText(candidate.mediaName, articleHost(candidate.url), 120),
    url: candidate.url,
    provider: candidate.providers?.join(", ") || candidate.provider,
    status,
    publishedAt: dateOnly(dates.publishedAt) || dateOnly(candidate.publishedAt),
    discoveredAt: dates.discoveredAt ?? candidate.discoveredAt ?? null,
    crawledAt: dates.crawledAt ?? null,
    ...(dates.contentExtracted ? { contentExtracted: true } : {}),
    ...(reason ? { reason: String(reason).slice(0, 240) } : {}),
    ...(hasId ? { id } : {}),
  };
}

function getRetryCandidates(input, keywords) {
  if (!Array.isArray(input) || input.length === 0 || input.length > MAX_ARTICLES) {
    throw new Error(`Jumlah kandidat crawling ulang harus antara 1 dan ${MAX_ARTICLES}.`);
  }
  return input.map((candidate) => {
    const url = normalizeArticleUrl(candidate?.url);
    if (!RETRYABLE_CRAWL_STATUSES.has(candidate?.status) || !url || !isPublicArticleUrl(url)) {
      throw new Error("Kandidat crawling ulang tidak valid atau tidak memenuhi syarat.");
    }
    return {
      title: safeDisplayText(candidate.title, articleHost(url), 500),
      url,
      mediaName: safeDisplayText(candidate.mediaName, articleHost(url), 120),
      provider: safeDisplayText(candidate.provider, "Hasil pencarian tersimpan di halaman", 120),
      keywords,
      publishedAt: dateOnly(candidate.publishedAt),
      discoveredAt: candidate.discoveredAt || null,
    };
  });
}

export default async function discoverNews(req, base44, { providerSelection = "both" } = {}) {
  try {
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const rawKeywords = Array.isArray(body?.keywords) ? body.keywords : [];
    const keywords = [
      ...new Set(
        rawKeywords
          .filter((value) => typeof value === "string")
          .map((value) => value.trim())
          .filter(Boolean),
      ),
    ];
    if (keywords.length === 0) {
      return Response.json(
        { error: "Tambahkan minimal satu kata kunci pencarian." },
        { status: 400 },
      );
    }
    if (keywords.length > MAX_KEYWORDS) {
      return Response.json(
        { error: `Maksimal ${MAX_KEYWORDS} kata kunci per pencarian.` },
        { status: 400 },
      );
    }
    if (keywords.some((keyword) => keyword.length > 120)) {
      return Response.json(
        { error: "Kata kunci tidak boleh lebih dari 120 karakter." },
        { status: 400 },
      );
    }

    const scope = ["hospital", "sumut", "national"].includes(body.scope) ? body.scope : "hospital";
    const dateFrom = body.dateFrom ? validDate(body.dateFrom) : null;
    const dateTo = body.dateTo ? validDate(body.dateTo) : null;
    if ((body.dateFrom && !dateFrom) || (body.dateTo && !dateTo)) {
      return Response.json({ error: "Format rentang tanggal tidak valid." }, { status: 400 });
    }
    if (dateFrom && dateTo && dateFrom > dateTo) {
      return Response.json(
        { error: "Tanggal awal tidak boleh melewati tanggal akhir." },
        { status: 400 },
      );
    }
    const maxArticles = Math.min(
      Math.max(Number(body.maxArticles) || MAX_ARTICLES, 1),
      MAX_ARTICLES,
    );
    const maxPerQuery = Math.min(
      Math.max(Number(body.maxPerQuery) || Math.ceil(maxArticles / keywords.length), 1),
      100,
    );
    const retryOnly = body.retryCandidates !== undefined;
    const retryCandidates = retryOnly ? getRetryCandidates(body.retryCandidates, keywords) : null;
    const providerJobs = retryOnly
      ? []
      : providerSelection === "apify"
        ? [
            {
              name: "Apify Google News",
              run: () =>
                discoverWithApify(
                  keywords,
                  dateFrom,
                  dateTo,
                  maxPerQuery,
                  Array.isArray(body.resumeRuns) ? body.resumeRuns : null,
                ),
            },
          ]
        : [
            { name: "GDELT", run: () => discoverWithGdelt(keywords, scope, dateFrom, dateTo) },
            {
              name: "Apify Google News",
              run: () => discoverWithApify(keywords, dateFrom, dateTo, maxPerQuery),
            },
          ];
    const providerResults = retryOnly
      ? []
      : await Promise.allSettled(providerJobs.map((provider) => provider.run()));
    const providers = providerResults.map((result, index) => {
      const name = providerJobs[index].name;
      if (result.status === "rejected") {
        return {
          name,
          status: "failed",
          found: 0,
          error: result.reason?.message || "Provider tidak dapat diakses.",
        };
      }
      return {
        name,
        status: result.value.status || "completed",
        found: result.value.articles.length,
        ...(result.value.error ? { error: result.value.error } : {}),
        ...(result.value.runs ? { keywords: result.value.runs } : {}),
        ...(result.value.truncated ? { truncated: true } : {}),
      };
    });
    const successfulProviders = retryOnly
      ? [{ status: "fulfilled", value: { articles: retryCandidates } }]
      : providerResults.filter(
          (result) =>
            result.status === "fulfilled" &&
            ["completed", "partial", "running"].includes(result.value.status),
        );
    if (
      !retryOnly &&
      successfulProviders.length === 0 &&
      providers.every((provider) => provider.status === "failed")
    ) {
      return Response.json({
        status: "failed",
        error: "Semua provider pencarian gagal. Tidak ada artikel yang disimpan.",
        providers,
        articles: [],
        found: 0,
        crawled: 0,
        created: 0,
        skipped: 0,
        failed: 0,
      });
    }

    const articlesByProvider = successfulProviders.map((result) => result.value.articles);
    const interleavedArticles = [];
    for (
      let index = 0;
      articlesByProvider.some((articles) => index < articles.length);
      index += 1
    ) {
      for (const articles of articlesByProvider) {
        if (articles[index]) interleavedArticles.push(articles[index]);
      }
    }
    const discovered = deduplicateDiscoveredArticles(interleavedArticles).filter((article) =>
      isPublicArticleUrl(article.url),
    );
    const existingByUrl = await loadExistingArticleUrls(base44);

    const statuses = [];
    const candidates = [];
    for (const article of discovered) {
      const existingArticle = existingByUrl.get(normalizeArticleUrl(article.url));
      if (existingArticle) {
        statuses.push(
          articleStatus(article, "duplicate", "Artikel sudah ada di database.", existingArticle.id),
        );
      } else {
        candidates.push(article);
      }
    }

    const crawlCandidates = candidates.slice(0, maxArticles);
    for (const article of candidates.slice(maxArticles)) {
      statuses.push(
        articleStatus(
          article,
          "not_crawled",
          `Batas ${maxArticles} artikel per pencarian tercapai.`,
        ),
      );
    }

    let crawledItems = [];
    let crawlError = "";
    let crawledAt = null;
    if (crawlCandidates.length > 0) {
      try {
        crawledItems = await crawlArticleUrls(crawlCandidates.map((article) => article.url));
      } catch (error) {
        crawlError = error.message || "Ekstraksi artikel tidak dapat dijalankan.";
      } finally {
        crawledAt = new Date().toISOString();
      }
    }

    const sourceRegistration = await resolveMediaSources(
      [
        ...discovered,
        ...crawledItems.map((item) => ({
          url: item.canonicalUrl || item.url,
          mediaName: item.title,
        })),
      ],
      base44,
    );
    const extractedArticles = [];
    const seenCanonicalUrls = new Set();
    for (let index = 0; index < crawlCandidates.length; index += 1) {
      const candidate = crawlCandidates[index];
      const normalizedCandidateUrl = normalizeArticleUrl(candidate.url);
      const matchingItems = crawledItems.filter(
        (result) => result.matchable !== false && result.requestedUrl === normalizedCandidateUrl,
      );
      if (crawlError || matchingItems.length !== 1) {
        statuses.push(
          articleStatus(
            candidate,
            "failed",
            crawlError ||
              (matchingItems.length > 1
                ? "Lebih dari satu hasil crawler cocok dengan URL awal; hasil tidak dipasangkan."
                : "Hasil crawler tidak memiliki identitas URL awal yang cocok; hasil tidak dipasangkan."),
            undefined,
            { crawledAt },
          ),
        );
        continue;
      }
      const item = matchingItems[0];
      if (item.status === "summary_only") {
        statuses.push(
          articleStatus(
            candidate,
            "summary_only",
            "Hanya ringkasan halaman yang ditemukan; ringkasan tidak disimpan sebagai isi artikel.",
            undefined,
            {
              publishedAt: dateOnly(item.publishedAt) || dateOnly(candidate.publishedAt),
              crawledAt,
            },
          ),
        );
        continue;
      }
      if (item.status && item.status !== "extracted") {
        const status = CRAWL_FAILURE_STATUSES.has(item.status) ? item.status : "failed";
        statuses.push(
          articleStatus(
            candidate,
            status,
            item.error || "Isi artikel gagal diekstrak.",
            undefined,
            { crawledAt },
          ),
        );
        continue;
      }
      if (!item?.text || item.text.trim().length < MIN_ARTICLE_LENGTH) {
        statuses.push(
          articleStatus(candidate, "failed", "Isi artikel tidak berhasil diekstrak.", undefined, {
            crawledAt,
          }),
        );
        continue;
      }

      const articleUrl = normalizeArticleUrl(item.canonicalUrl || item.url);
      const contentExtracted = { crawledAt, contentExtracted: true };
      if (
        !item.url ||
        !isPublicArticleUrl(item.url) ||
        !articleUrl ||
        !isPublicArticleUrl(articleUrl)
      ) {
        statuses.push(
          articleStatus(
            candidate,
            "failed",
            "URL kanonis bukan website publik yang valid.",
            undefined,
            contentExtracted,
          ),
        );
        continue;
      }
      const normalizedUrl = normalizeArticleUrl(articleUrl);
      if (existingByUrl.has(normalizedUrl)) {
        statuses.push(
          articleStatus(
            { ...candidate, url: normalizedUrl },
            "duplicate",
            "URL kanonis sudah ada di database.",
            existingByUrl.get(normalizedUrl).id,
            {
              publishedAt: dateOnly(item.publishedAt) || dateOnly(candidate.publishedAt),
              ...contentExtracted,
            },
          ),
        );
        continue;
      }
      if (seenCanonicalUrls.has(normalizedUrl)) {
        statuses.push(
          articleStatus(
            { ...candidate, url: normalizedUrl },
            "duplicate",
            "URL kanonis sudah diproses untuk kandidat lain dalam pencarian ini.",
            undefined,
            contentExtracted,
          ),
        );
        continue;
      }
      seenCanonicalUrls.add(normalizedUrl);

      const publishedAt = dateOnly(item.publishedAt) || dateOnly(candidate.publishedAt);
      if (!publishedAt) {
        statuses.push(
          articleStatus(
            candidate,
            "date_unverified",
            "Tanggal publikasi tidak tersedia; kandidat tidak disimpan karena kolom tanggal wajib diisi.",
            undefined,
            contentExtracted,
          ),
        );
        continue;
      }
      if (!withinDateRange(publishedAt, dateFrom, dateTo)) {
        statuses.push(
          articleStatus(
            candidate,
            "out_of_range",
            "Tanggal publikasi berada di luar rentang pencarian.",
            undefined,
            { publishedAt, ...contentExtracted },
          ),
        );
        continue;
      }

      const title = String(item.title || candidate.title)
        .trim()
        .slice(0, 500);
      const content = String(item.text).trim().slice(0, 15000);
      const mediaName = String(candidate.mediaName || articleHost(articleUrl)).slice(0, 200);
      const institutional = assessInstitutionalRelevance(
        `${title} ${candidate.summary || ""} ${content} ${mediaName}`,
      );
      if (institutional.level === "not_relevant") {
        statuses.push(
          articleStatus(candidate, "irrelevant", institutional.reason, undefined, {
            publishedAt,
            ...contentExtracted,
          }),
        );
        continue;
      }
      if (
        !isRelevantNews({ title, summary: candidate.summary, content, mediaName }, keywords, scope)
      ) {
        statuses.push(
          articleStatus(
            candidate,
            "irrelevant",
            "Konten tidak memenuhi filter relevansi.",
            undefined,
            {
              publishedAt,
              ...contentExtracted,
            },
          ),
        );
        continue;
      }

      const sourceHost = articleHost(articleUrl);
      const registeredSource = sourceRegistration.sourceByHost.get(sourceHost);
      const aiRawResult = {
        institutional_relevance: institutional.level,
        institutional_evidence: institutional.evidence,
        institutional_reason: institutional.reason,
        needs_institutional_review: institutional.level === "uncertain",
      };
      extractedArticles.push({
        candidate,
        normalizedUrl,
        sourceHost,
        publishedAt,
        crawledAt,
        data: {
          judul: title,
          url: normalizedUrl,
          tanggal: publishedAt,
          isi: content,
          media_name: registeredSource?.nama_media || sourceHost,
          media_source_id: registeredSource?.id || null,
          kata_kunci: candidate.keywords,
          ai_raw_result: aiRawResult,
          is_demo: false,
        },
      });
    }

    if (extractedArticles.length > 0) {
      for (const article of extractedArticles) {
        const source = sourceRegistration.sourceByHost.get(article.sourceHost);
        if (source) {
          article.data.media_name = source.nama_media;
          article.data.media_source_id = source.id;
        }
      }
    }

    let createdRows = [];
    if (extractedArticles.length > 0) {
      try {
        createdRows = await base44.entities.NewsArticle.bulkCreate(
          extractedArticles.map((article) => article.data),
        );
      } catch (error) {
        for (const article of extractedArticles) {
          statuses.push(
            articleStatus(
              { ...article.candidate, url: article.normalizedUrl },
              "save_failed",
              error.message || "Penyimpanan artikel gagal.",
              undefined,
              {
                publishedAt: article.publishedAt,
                crawledAt: article.crawledAt,
                contentExtracted: true,
              },
            ),
          );
        }
      }

      const savedRowsByUrl = new Map();
      const invalidReturnedRows = new Set();
      if (Array.isArray(createdRows)) {
        for (const row of createdRows) {
          const normalizedUrl = normalizeArticleUrl(row?.url);
          const hasId =
            (typeof row?.id === "string" && row.id.trim().length > 0) ||
            (typeof row?.id === "number" && Number.isFinite(row.id));
          if (!normalizedUrl || !hasId) continue;
          if (savedRowsByUrl.has(normalizedUrl)) {
            invalidReturnedRows.add(normalizedUrl);
          } else {
            savedRowsByUrl.set(normalizedUrl, row);
          }
        }
      }

      if (statuses.filter((article) => article.status === "save_failed").length === 0) {
        for (const article of extractedArticles) {
          const saved = savedRowsByUrl.get(article.normalizedUrl);
          const isUnambiguousMatch = saved && !invalidReturnedRows.has(article.normalizedUrl);
          statuses.push(
            articleStatus(
              { ...article.candidate, url: article.normalizedUrl },
              isUnambiguousMatch ? "saved" : "save_unverified",
              isUnambiguousMatch
                ? "Isi artikel berhasil diekstrak dan disimpan."
                : "Hasil insert tidak mengembalikan tepat satu baris dengan URL dan ID yang cocok; status penyimpanan tidak dapat diverifikasi.",
              isUnambiguousMatch ? saved.id : undefined,
              {
                publishedAt: article.publishedAt,
                crawledAt: article.crawledAt,
                contentExtracted: true,
              },
            ),
          );
        }
      }
    }

    const failed = statuses.filter(
      (article) =>
        CRAWL_FAILURE_STATUSES.has(article.status) ||
        ["failed", "save_failed", "save_unverified"].includes(article.status),
    ).length;
    const waitingForConfiguration = statuses.filter(
      (article) => article.status === "waiting_for_configuration",
    ).length;
    const skipped = statuses.filter((article) => article.status === "duplicate").length;
    const created = statuses.filter((article) => article.status === "saved").length;
    const irrelevant = statuses.filter((article) => article.status === "irrelevant").length;
    const outOfRange = statuses.filter((article) => article.status === "out_of_range").length;
    const dateUnverified = statuses.filter(
      (article) => article.status === "date_unverified",
    ).length;
    const summaryOnly = statuses.filter((article) => article.status === "summary_only").length;
    const hasUnknownProvider = providers.some((provider) => provider.status === "unknown");
    const hasProviderFailure = providers.some((provider) => provider.status === "failed");
    const hasIncompleteArticles = statuses.some((article) =>
      [
        "failed",
        "save_failed",
        "save_unverified",
        "not_crawled",
        "waiting_for_configuration",
        "summary_only",
        ...CRAWL_FAILURE_STATUSES,
      ].includes(article.status),
    );
    const overallStatus = providers.some((provider) => provider.status === "running")
      ? "running"
      : hasUnknownProvider && successfulProviders.length === 0
        ? "unknown"
        : hasProviderFailure && successfulProviders.length === 0
          ? "failed"
          : providers.some((provider) =>
                ["partial", "failed", "unknown"].includes(provider.status),
              ) || hasIncompleteArticles
            ? "partial"
            : "completed";
    const crawled = crawlCandidates.filter((candidate) =>
      crawledItems.some(
        (item) =>
          item.requestedUrl === normalizeArticleUrl(candidate.url) &&
          item.text?.trim().length >= MIN_ARTICLE_LENGTH,
      ),
    ).length;
    return Response.json({
      status: overallStatus,
      providers,
      found: discovered.length,
      crawled,
      created,
      skipped,
      failed,
      irrelevant,
      outOfRange,
      dateUnverified,
      summaryOnly,
      waitingForConfiguration,
      retryOnly,
      sourcesAdded: 0,
      sourceCandidates: sourceRegistration.sourceCandidates,
      sourceRegistrationErrors: [],
      articles: statuses,
    });
  } catch (error) {
    return Response.json({ error: error.message || "Pencarian berita gagal." }, { status: 500 });
  }
}
