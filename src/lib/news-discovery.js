const TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "mc_cid",
  "mc_eid",
  "ref",
  "source",
]);

const HOSPITAL_TERMS = [
  "rsup h adam malik",
  "rsup adam malik",
  "rs adam malik",
  "adam malik",
];

const HEALTH_TERMS = [
  "kesehatan",
  "rumah sakit",
  "pelayanan kesehatan",
  "layanan kesehatan",
  "pasien",
  "dokter",
  "medis",
  "rumah sakit umum",
  "rsud",
  "rsup",
  "bpjs",
  "klinik",
  "penyakit",
];

const REGIONAL_TERMS = [
  "sumatera utara",
  "sumut",
  "medan",
  "deli serdang",
  "binjai",
  "danau toba",
];

export function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function normalizeArticleUrl(value) {
  try {
    const url = new URL(String(value || ""));
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return "";
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      const normalizedKey = key.toLowerCase();
      if (normalizedKey.startsWith("utm_") || TRACKING_PARAMS.has(normalizedKey)) {
        url.searchParams.delete(key);
      }
    }
    url.searchParams.sort();
    if (url.pathname !== "/") url.pathname = url.pathname.replace(/\/+$/, "");
    return url.toString();
  } catch {
    return "";
  }
}

export function isPublicArticleUrl(value) {
  const normalized = normalizeArticleUrl(value);
  if (!normalized) return false;
  const { hostname } = new URL(normalized);
  if (
    hostname === "localhost" ||
    hostname === "local" ||
    hostname === "internal" ||
    hostname === "test" ||
    hostname === "invalid" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".test")
  ) {
    return false;
  }

  if (hostname.includes(":")) return false;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)) {
    const octets = hostname.split(".").map(Number);
    if (octets.some((octet) => octet < 0 || octet > 255)) return false;
    const [first, second] = octets;
    if (
      first === 0 ||
      first === 10 ||
      first === 127 ||
      first >= 224 ||
      (first === 169 && second === 254) ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 168) ||
      (first === 192 && second === 0 && octets[2] === 0) ||
      (first === 198 && (second === 18 || second === 19 || second === 51)) ||
      (first === 203 && second === 0 && octets[2] === 113) ||
      (first === 100 && second >= 64 && second <= 127)
    ) {
      return false;
    }
  }
  return true;
}

function toIsoDate(value) {
  if (!value) return null;
  const gdelt = String(value).match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z?$/);
  const date = gdelt
    ? new Date(`${gdelt[1]}-${gdelt[2]}-${gdelt[3]}T${gdelt[4]}:${gdelt[5]}:${gdelt[6]}Z`)
    : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function parseGdeltArticles(payload, keywords = []) {
  const articles = Array.isArray(payload?.articles) ? payload.articles : [];
  return articles
    .map((article) => {
      const url = normalizeArticleUrl(article.url);
      const title = String(article.title || "").trim();
      if (!url || !title) return null;
      return {
        title,
        url,
        publishedAt: null,
        discoveredAt: toIsoDate(article.seendate),
        summary: "",
        mediaName: String(article.sourceCommonName || article.domain || "").trim(),
        sourceUrl: normalizeArticleUrl(`https://${article.domain || new URL(url).hostname}`),
        provider: "GDELT",
        keywords: [...keywords],
      };
    })
    .filter(Boolean);
}

export function deduplicateDiscoveredArticles(articles) {
  const byUrl = new Map();
  for (const article of articles) {
    const url = normalizeArticleUrl(article.url);
    if (!url) continue;
    const existing = byUrl.get(url);
    if (!existing) {
      byUrl.set(url, { ...article, url, keywords: [...new Set(article.keywords || [])] });
      continue;
    }
    existing.keywords = [...new Set([...existing.keywords, ...(article.keywords || [])])];
    existing.providers = [...new Set([...(existing.providers || [existing.provider]), article.provider])];
    if (!existing.publishedAt && article.publishedAt) existing.publishedAt = article.publishedAt;
    if (!existing.summary && article.summary) existing.summary = article.summary;
    if (!existing.mediaName && article.mediaName) existing.mediaName = article.mediaName;
    if (!existing.sourceUrl && article.sourceUrl) existing.sourceUrl = article.sourceUrl;
  }
  return [...byUrl.values()];
}

function containsTerm(text, term) {
  const normalizedTerm = normalizeText(term);
  return normalizedTerm.length < 3
    ? ` ${text} `.includes(` ${normalizedTerm} `)
    : text.includes(normalizedTerm);
}

export function isRelevantNews(article, keywords, scope = "hospital") {
  const text = normalizeText([
    article?.title,
    article?.summary,
    article?.content,
    article?.mediaName,
  ].join(" "));
  const directMention = HOSPITAL_TERMS.some((term) => containsTerm(text, term));
  if (directMention) return true;

  const keywordMatch = (keywords || []).some((keyword) => containsTerm(text, keyword));
  const healthRelated = HEALTH_TERMS.some((term) => containsTerm(text, term));
  if (!keywordMatch || !healthRelated) return false;

  if (scope === "sumut") {
    return REGIONAL_TERMS.some((term) => containsTerm(text, term));
  }
  return true;
}
