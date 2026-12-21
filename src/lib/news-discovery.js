const TRACKING_PARAMS = new Set([
  "dclid",
  "fbclid",
  "gbraid",
  "gclid",
  "igshid",
  "mc_cid",
  "mc_eid",
  "mkt_tok",
  "msclkid",
  "twclid",
  "wbraid",
  "yclid",
]);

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
    const raw = String(value || "").trim();
    if (raw.length > 2048) return "";
    const url = new URL(raw);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return "";
    url.hostname = url.hostname.toLowerCase();
    url.hash = "";
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/$/, "");
    for (const key of [...url.searchParams.keys()]) {
      const normalizedKey = key.toLowerCase();
      if (normalizedKey.startsWith("utm_") || TRACKING_PARAMS.has(normalizedKey)) {
        url.searchParams.delete(key);
      }
    }
    return url.toString();
  } catch {
    return "";
  }
}

export function normalizePublicationDate(value) {
  const raw = typeof value === "string" ? value.trim() : "";
  const match = raw.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:\d{2}))?$/,
  );
  if (!match) return null;

  const [, yearValue, monthValue, dayValue, hourValue, minuteValue, secondValue, , zone] = match;
  const year = Number(yearValue);
  const month = Number(monthValue);
  const day = Number(dayValue);
  const hour = hourValue === undefined ? 0 : Number(hourValue);
  const minute = minuteValue === undefined ? 0 : Number(minuteValue);
  const second = secondValue === undefined ? 0 : Number(secondValue);
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysInMonth[month - 1] ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return null;
  }

  if (zone && zone !== "Z") {
    const offsetHours = Number(zone.slice(1, 3));
    const offsetMinutes = Number(zone.slice(4, 6));
    if (offsetHours > 14 || offsetMinutes > 59 || (offsetHours === 14 && offsetMinutes > 0)) {
      return null;
    }
  }

  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function isPublicArticleUrl(value) {
  const normalized = normalizeArticleUrl(value);
  if (!normalized) return false;
  const { hostname } = new URL(normalized);
  const unwrappedHostname = hostname
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "")
    .toLowerCase();
  if (unwrappedHostname.includes(":")) return isPublicIPv6(unwrappedHostname);
  if (/^\d+(?:\.\d+){0,3}$/.test(unwrappedHostname)) return isPublicIPv4(unwrappedHostname);
  if (
    unwrappedHostname === "localhost" ||
    unwrappedHostname === "local" ||
    unwrappedHostname === "internal" ||
    unwrappedHostname === "test" ||
    unwrappedHostname === "invalid" ||
    unwrappedHostname === "example" ||
    unwrappedHostname.endsWith(".localhost") ||
    unwrappedHostname.endsWith(".local") ||
    unwrappedHostname.endsWith(".internal") ||
    unwrappedHostname.endsWith(".localdomain") ||
    unwrappedHostname.endsWith(".lan") ||
    unwrappedHostname.endsWith(".corp") ||
    unwrappedHostname.endsWith(".intranet") ||
    unwrappedHostname.endsWith(".private") ||
    unwrappedHostname.endsWith(".home") ||
    unwrappedHostname.endsWith(".test") ||
    unwrappedHostname.endsWith(".invalid") ||
    unwrappedHostname.endsWith(".example") ||
    unwrappedHostname.endsWith(".home.arpa") ||
    unwrappedHostname.endsWith(".arpa") ||
    unwrappedHostname.endsWith(".onion") ||
    unwrappedHostname.endsWith(".alt") ||
    !unwrappedHostname.includes(".")
  ) {
    return false;
  }

  return true;
}

function isPublicIPv4(value) {
  const parts = value.split(".");
  if (parts.length !== 4 || parts.some((part) => !/^\d{1,3}$/.test(part))) return false;
  const octets = parts.map(Number);
  if (octets.some((octet) => octet > 255)) return false;
  const [a, b, c] = octets;
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 192 && b === 31 && c === 196) ||
    (a === 192 && b === 52 && c === 193) ||
    (a === 192 && b === 88 && c === 99) ||
    (a === 192 && b === 175 && c === 48) ||
    (a === 198 && (b === 18 || b === 19 || b === 51)) ||
    (a === 203 && b === 0 && c === 113)
  );
}

function parseIPv6(value) {
  let input = value.toLowerCase();
  if (input.includes(".")) {
    const lastColon = input.lastIndexOf(":");
    const ipv4 = input.slice(lastColon + 1);
    if (!/^\d+\.\d+\.\d+\.\d+$/.test(ipv4)) return null;
    const octets = ipv4.split(".").map(Number);
    const high = ((octets[0] << 8) | octets[1]).toString(16);
    const low = ((octets[2] << 8) | octets[3]).toString(16);
    input = `${input.slice(0, lastColon)}:${high}:${low}`;
  }

  if ((input.match(/::/g) || []).length > 1) return null;
  const compressed = input.includes("::");
  const [leftValue, rightValue = ""] = input.split("::");
  const left = leftValue ? leftValue.split(":") : [];
  const right = rightValue ? rightValue.split(":") : [];
  const missing = 8 - left.length - right.length;
  if ((!compressed && missing !== 0) || (compressed && missing < 1)) return null;
  const groups = [...left, ...Array(compressed ? missing : 0).fill("0"), ...right];
  if (groups.length !== 8 || groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) {
    return null;
  }
  return groups.map((group) => parseInt(group, 16));
}

function isPublicIPv6(value) {
  const groups = parseIPv6(value);
  if (!groups) return false;
  if (groups.slice(0, 7).every((group) => group === 0) && groups[7] === 1) return false;
  if (groups.slice(0, 6).every((group) => group === 0) && groups[6] === 0 && groups[7] === 0) {
    return false;
  }
  if (groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff) {
    return isPublicIPv4(
      `${groups[6] >>> 8}.${groups[6] & 255}.${groups[7] >>> 8}.${groups[7] & 255}`,
    );
  }
  if (groups.slice(0, 6).every((group) => group === 0)) {
    return false;
  }

  const first = groups[0];
  const second = groups[1];
  if (first < 0x2000 || first >= 0x4000) return false;
  if ((first & 0xfe00) === 0xfc00) return false;
  if ((first & 0xffc0) === 0xfe80 || (first & 0xffc0) === 0xfec0) return false;
  if ((first & 0xff00) === 0xff00) return false;
  if (
    first === 0x2001 &&
    (second <= 0x01ff || (second >= 0x0010 && second <= 0x002f) || second === 0x0db8)
  ) {
    return false;
  }
  if (first === 0x2002 || (first === 0x3fff && (second & 0xfff0) === 0)) return false;
  if (first === 0x0064 && second === 0xff9b) return false;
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
      const title = String(article.title || "")
        .trim()
        .slice(0, 500);
      if (!url || !title) return null;
      return {
        title,
        url,
        publishedAt: null,
        discoveredAt: toIsoDate(article.seendate),
        summary: "",
        mediaName: String(article.sourceCommonName || article.domain || "")
          .replace(/\p{Cc}/gu, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 120),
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
    existing.providers = [
      ...new Set([...(existing.providers || [existing.provider]), article.provider]),
    ];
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

const HOSPITAL_TERMS = [
  "rsup h adam malik",
  "rsup haji adam malik",
  "rsup adam malik",
  "rs h adam malik",
  "rs haji adam malik",
  "rs adam malik",
  "rumah sakit h adam malik",
  "rumah sakit adam malik",
  "adam malik hospital",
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
const REGIONAL_TERMS = ["sumatera utara", "sumut", "medan", "deli serdang", "binjai", "danau toba"];
const HOSPITAL_CONTEXT_TERMS = [
  "rumah sakit",
  "rsup",
  "rsud",
  "dokter",
  "perawat",
  "tenaga kesehatan",
  "direktur",
  "direksi",
  "pasien",
  "rujukan",
  "kerja sama rumah sakit",
  "kolaborasi rumah sakit",
];
const BROAD_KEYWORDS = new Set([
  "adam malik",
  "bpjs",
  "dokter",
  "kesehatan",
  "layanan",
  "medan",
  "pasien",
  "pelayanan",
  "rumah sakit",
  "sumatera utara",
  "sumut",
]);

const RSUP_ADAM_MALIK_TERMS = [
  "rsup h adam malik",
  "rsup haji adam malik",
  "rsup adam malik",
  "rs h adam malik",
  "rs haji adam malik",
  "rs adam malik",
  "rumah sakit h adam malik",
  "rumah sakit adam malik",
  "rumah sakit umum pusat h adam malik",
  "rumah sakit umum pusat adam malik",
  "adam malik hospital",
];

export function assessInstitutionalRelevance(text) {
  const normalized = normalizeText(text || "");
  const specificMatches = RSUP_ADAM_MALIK_TERMS.filter((term) => containsTerm(normalized, term));

  if (specificMatches.length > 0) {
    return {
      level: "relevant",
      evidence: specificMatches,
      reason: "Referensi spesifik RSUP H. Adam Malik ditemukan.",
    };
  }

  if (containsTerm(normalized, "adam malik")) {
    return {
      level: "uncertain",
      evidence: ["adam malik"],
      reason:
        "Penyebutan 'Adam Malik' tanpa konteks rumah sakit spesifik RSUP H. Adam Malik; perlu verifikasi institusi.",
    };
  }

  const hasGenericHospital = HOSPITAL_CONTEXT_TERMS.some((term) => containsTerm(normalized, term));
  if (hasGenericHospital) {
    return {
      level: "not_relevant",
      evidence: [],
      reason: "Konten berkaitan dengan fasilitas kesehatan lain, bukan RSUP H. Adam Malik.",
    };
  }

  return {
    level: "not_relevant",
    evidence: [],
    reason: "Tidak ada indikasi relevansi terhadap RSUP H. Adam Malik.",
  };
}

export function isRelevantNews(article, keywords, scope = "hospital") {
  const text = normalizeText(
    [article?.title, article?.summary, article?.content, article?.mediaName].join(" "),
  );
  if (HOSPITAL_TERMS.some((term) => containsTerm(text, term))) return true;

  const hasNamedPerson = containsTerm(text, "adam malik");
  const hasHospitalContext = HOSPITAL_CONTEXT_TERMS.some((term) => containsTerm(text, term));
  if (hasNamedPerson && hasHospitalContext) return true;

  const keywordMatch = (keywords || []).some((keyword) => {
    const normalizedKeyword = normalizeText(keyword);
    return (
      normalizedKeyword.length >= 5 &&
      !BROAD_KEYWORDS.has(normalizedKeyword) &&
      containsTerm(text, keyword)
    );
  });
  const healthRelated = HEALTH_TERMS.some((term) => containsTerm(text, term));
  if (!keywordMatch || !healthRelated || !hasHospitalContext) return false;
  if (scope === "sumut" || scope === "hospital") {
    return REGIONAL_TERMS.some((term) => containsTerm(text, term));
  }
  return scope === "national";
}
