import {
  isPublicArticleUrl,
  normalizeArticleUrl,
  normalizePublicationDate,
} from "../news-discovery";

const API_BASE = "https://api.apify.com/v2";
const ACTOR_ID = "lhotanova~google-news-scraper";
const MAX_KEYWORDS = 50;
const MAX_ITEMS_PER_KEYWORD = 100;
const MAX_TOTAL_ITEMS = 100;
const MAX_CONCURRENT_RUNS = 2;
const MAX_API_RESPONSE_BYTES = 1024 * 1024;
const DATASET_PAGE_SIZE = 50;
const MAX_POLLS = 8;
const POLL_INTERVAL_MS = 2000;
const MAX_POLL_WINDOW_MS = 18000;
const START_TIMEOUT_MS = 5000;
const POLL_TIMEOUT_MS = 3000;
const DATASET_TIMEOUT_MS = 3000;
const TERMINAL_STATUSES = new Set(["SUCCEEDED", "FAILED", "ABORTED", "TIMED-OUT"]);
const KNOWN_STATUSES = new Set([
  "READY",
  "RUNNING",
  "SUCCEEDED",
  "FAILED",
  "ABORTED",
  "TIMED-OUT",
  "ABORTING",
  "TIMING-OUT",
]);

function errorMessage(error) {
  return String(error?.message || "Permintaan Apify gagal.").slice(0, 240);
}

function startFailure(keyword, error) {
  const message = errorMessage(error);
  const status = /^Apify 4\d\d:/.test(message) ? "START_ERROR" : "STATUS_UNKNOWN";
  return {
    keyword,
    runId: null,
    datasetId: null,
    status,
    error:
      status === "STATUS_UNKNOWN" ? `Pembuatan Actor belum terkonfirmasi: ${message}` : message,
    itemsFetched: 0,
    truncated: false,
    datasetStatus: "not_fetched",
  };
}

async function readBoundedBody(response, controller) {
  const contentLength = Number(response.headers.get("content-length") || 0);
  if (contentLength > MAX_API_RESPONSE_BYTES) {
    controller.abort();
    throw new Error("Respons Apify melebihi batas ukuran.");
  }
  if (!response.body) return "";

  const reader = response.body.getReader();
  const chunks = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > MAX_API_RESPONSE_BYTES) {
      controller.abort();
      await reader.cancel();
      throw new Error("Respons Apify melebihi batas ukuran.");
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

async function requestApify(path, token, { method = "GET", body, timeoutMs }) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: controller.signal,
    });
    const text = await readBoundedBody(response, controller);
    let payload = null;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        throw new Error("Respons Apify bukan JSON yang valid.");
      }
    }

    if (!response.ok) {
      throw new Error(
        `Apify ${response.status}: ${String(payload?.error?.message || "permintaan ditolak").slice(0, 180)}`,
      );
    }
    return payload;
  } finally {
    clearTimeout(timeout);
  }
}

function validateKeywords(keywords) {
  if (!Array.isArray(keywords) || keywords.length === 0) {
    throw new Error("Keyword wajib diisi");
  }
  const normalized = [
    ...new Set(
      keywords
        .filter((keyword) => typeof keyword === "string")
        .map((keyword) => keyword.trim())
        .filter(Boolean),
    ),
  ];
  if (normalized.length === 0 || normalized.length > MAX_KEYWORDS) {
    throw new Error(`Jumlah keyword harus antara 1 dan ${MAX_KEYWORDS}`);
  }
  if (normalized.some((keyword) => keyword.length > 120)) {
    throw new Error("Keyword tidak boleh lebih dari 120 karakter");
  }
  return normalized;
}

function articleFromItem(item, keyword) {
  const publishedAtValue = item.publishedAt || item.date || item.publishDate || "";
  return {
    title: String(item.title || item.headline || item.name || "")
      .trim()
      .slice(0, 500),
    url: normalizeArticleUrl(item.link || item.url || item.guid || ""),
    publishedAt: normalizePublicationDate(publishedAtValue),
    summary: String(item.description || item.summary || item.snippet || "")
      .trim()
      .slice(0, 2000),
    mediaName: String(item.source || item.publisher || item.publisherName || "")
      .replace(/\p{Cc}/gu, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120),
    provider: "Apify Google News",
    keywords: [keyword],
    discoveredAt: null,
  };
}

async function startRun(keyword, limit, dateFrom, dateTo, token) {
  const input = {
    query: keyword,
    language: "ID:id",
    maxItems: limit,
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
  };
  const payload = await requestApify(`/acts/${ACTOR_ID}/runs`, token, {
    method: "POST",
    body: input,
    timeoutMs: START_TIMEOUT_MS,
  });
  const data = payload?.data;
  if (!data?.id) throw new Error("Apify tidak mengembalikan ID run.");
  return {
    keyword,
    runId: data.id,
    actorId: data.actId || null,
    datasetId: data.defaultDatasetId || null,
    status: KNOWN_STATUSES.has(String(data.status || "").toUpperCase())
      ? String(data.status).toUpperCase()
      : "STATUS_UNKNOWN",
    error: KNOWN_STATUSES.has(String(data.status || "").toUpperCase())
      ? ""
      : "Apify tidak mengembalikan status run yang dapat dikenali.",
    itemsFetched: 0,
    truncated: false,
    datasetStatus: "pending",
  };
}

async function pollRun(run, token, expectedActorId, timeoutMs) {
  run.pollCount = (run.pollCount || 0) + 1;
  try {
    const payload = await requestApify(`/actor-runs/${encodeURIComponent(run.runId)}`, token, {
      timeoutMs,
    });
    const data = payload?.data;
    if (
      data?.id !== run.runId ||
      (expectedActorId && data?.actId !== expectedActorId) ||
      (run.actorId && data?.actId && data.actId !== run.actorId)
    ) {
      run.status = "STATUS_UNKNOWN";
      run.error = "Run ID tidak dapat diverifikasi sebagai run Actor pencarian ini.";
      return;
    }
    const status = String(data?.status || "").toUpperCase();
    if (!KNOWN_STATUSES.has(status)) {
      run.status = "STATUS_UNKNOWN";
      run.error = "Status run Apify kosong atau tidak dikenali.";
      return;
    }
    run.status = status;
    run.actorId = data.actId || run.actorId;
    if (data?.defaultDatasetId) run.datasetId = data.defaultDatasetId;
    run.error = "";
  } catch (error) {
    run.status = "POLL_ERROR";
    run.error = errorMessage(error);
  }
}

async function pollRuns(runs, token, expectedActorId, deadline, stopPolling) {
  for (let attempt = 0; attempt < MAX_POLLS; attempt += 1) {
    const pending = runs.filter(
      (run) => run.runId && !TERMINAL_STATUSES.has(run.status) && run.status !== "DATASET_ERROR",
    );
    if (pending.length === 0 || stopPolling?.()) break;
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) break;
    if (attempt > 0) {
      await new Promise((resolve) =>
        setTimeout(resolve, Math.min(POLL_INTERVAL_MS, Math.max(remainingMs, 0))),
      );
    }
    const requestTimeoutMs = Math.max(1, Math.min(POLL_TIMEOUT_MS, deadline - Date.now()));
    await Promise.all(pending.map((run) => pollRun(run, token, expectedActorId, requestTimeoutMs)));
    if (stopPolling?.()) break;
  }

  for (const run of runs) {
    if (run.status === "RUNNING") {
      run.error = `Apify mengonfirmasi actor masih berjalan setelah ${run.pollCount || 0} pemeriksaan.`;
    } else if (run.status === "READY" || run.status === "ABORTING" || run.status === "TIMING-OUT") {
      run.error = `Status Apify ${run.status} belum terminal setelah ${run.pollCount || 0} pemeriksaan.`;
    } else if (run.status === "STATUS_UNKNOWN" && !run.error) {
      run.error = "Status actor belum dapat diverifikasi dalam batas waktu pemeriksaan.";
    }
  }
}

async function readDataset(run, token, remaining) {
  if (!run.datasetId) {
    run.datasetStatus = "failed";
    run.error = "Run sukses tetapi ID dataset tidak tersedia.";
    return [];
  }

  const items = [];
  let offset = 0;
  while (items.length < remaining) {
    const limit = Math.min(DATASET_PAGE_SIZE, remaining - items.length);
    try {
      const page = await requestApify(
        `/datasets/${encodeURIComponent(run.datasetId)}/items?clean=true&limit=${limit}&offset=${offset}`,
        token,
        { timeoutMs: DATASET_TIMEOUT_MS },
      );
      if (!Array.isArray(page)) throw new Error("Format dataset Apify tidak valid.");
      items.push(...page);
      offset += page.length;
      if (page.length < limit) {
        run.datasetStatus = "fetched";
        return items;
      }
      if (items.length === remaining) {
        const probe = await requestApify(
          `/datasets/${encodeURIComponent(run.datasetId)}/items?clean=true&limit=1&offset=${offset}`,
          token,
          { timeoutMs: DATASET_TIMEOUT_MS },
        );
        if (!Array.isArray(probe)) throw new Error("Format dataset Apify tidak valid.");
        if (probe.length > 0) {
          run.truncated = true;
          run.error = `Dataset dibatasi hingga ${remaining} item; hasil tambahan tidak diambil.`;
        }
        run.datasetStatus = "fetched";
        return items;
      }
    } catch (error) {
      run.datasetStatus = "failed";
      run.error = errorMessage(error);
      return [];
    }
  }

  run.datasetStatus = "fetched";
  return items;
}

function apifyResultStatus(runs) {
  const isRunning = runs.some((run) => run.status === "RUNNING");
  if (isRunning) return "running";

  const hasSucceeded = runs.some(
    (run) => run.status === "SUCCEEDED" && run.datasetStatus === "fetched",
  );
  const hasUnverified = runs.some((run) =>
    ["POLL_ERROR", "STATUS_UNKNOWN", "READY", "ABORTING", "TIMING-OUT", "NOT_STARTED"].includes(
      run.status,
    ),
  );
  const hasFailed = runs.some(
    (run) =>
      ["FAILED", "ABORTED", "TIMED-OUT", "START_ERROR"].includes(run.status) ||
      run.datasetStatus === "failed",
  );
  const isComplete =
    runs.length > 0 &&
    runs.every(
      (run) => run.status === "SUCCEEDED" && run.datasetStatus === "fetched" && !run.truncated,
    );

  if (isComplete) return "completed";
  if (hasSucceeded) return "partial";
  if (hasUnverified) return "unknown";
  if (hasFailed) return "failed";
  return "unknown";
}

function serializeRun({
  keyword,
  runId,
  actorId,
  datasetId,
  status,
  datasetStatus,
  error,
  itemsFetched,
  truncated,
}) {
  return {
    keyword,
    runId: runId || null,
    status,
    datasetStatus: datasetStatus || "not_fetched",
    ...(actorId ? { actorId } : {}),
    ...(datasetId ? { datasetId } : {}),
    ...(error ? { error } : {}),
    itemsFetched: itemsFetched || 0,
    truncated: Boolean(truncated),
  };
}

async function collectRunResults(
  runs,
  token,
  perKeywordLimit,
  expectedActorId,
  deadline,
  stopPolling,
) {
  await pollRuns(
    runs.filter((run) => run.runId),
    token,
    expectedActorId,
    deadline,
    stopPolling,
  );

  const datasetResults = await Promise.all(
    runs.map(async (run) => {
      if (run.status !== "SUCCEEDED") {
        run.datasetStatus = "not_fetched";
        return [];
      }
      const items = await readDataset(run, token, perKeywordLimit);
      run.itemsFetched = run.datasetStatus === "fetched" ? items.length : 0;
      return run.datasetStatus === "fetched"
        ? items
            .map((item) => articleFromItem(item, run.keyword))
            .filter((article) => article.title && article.url && isPublicArticleUrl(article.url))
        : [];
    }),
  );

  return datasetResults.flat().slice(0, MAX_TOTAL_ITEMS);
}

function createResult(runs, articles) {
  const status = apifyResultStatus(runs);
  const hasPendingKeywords = runs.some((run) => run.status === "NOT_STARTED");
  const hasDatasetFailures = runs.some((run) => run.datasetStatus === "failed");
  const hasFailedRuns = runs.some((run) =>
    ["FAILED", "ABORTED", "TIMED-OUT", "START_ERROR"].includes(run.status),
  );
  const error =
    status === "running"
      ? "Sebagian actor masih berjalan; hasil Apify belum lengkap."
      : status === "unknown"
        ? "Status sebagian actor tidak dapat diverifikasi; hasil Apify belum dapat dianggap lengkap."
        : status === "partial"
          ? hasPendingKeywords
            ? "Sebagian keyword belum dijalankan; lanjutkan pencarian untuk memproses keyword tertunda."
            : hasDatasetFailures
              ? "Sebagian dataset gagal diambil; dataset tersebut dapat dicoba kembali tanpa membuat Actor baru."
              : hasFailedRuns
                ? "Sebagian keyword gagal; keyword yang gagal tidak dicoba ulang otomatis."
                : "Sebagian dataset terpotong; hasil Apify tidak lengkap."
          : status === "failed"
            ? "Semua keyword Apify gagal atau dataset tidak dapat diambil."
            : "";

  return {
    articles: articles.slice(0, MAX_TOTAL_ITEMS),
    status,
    ...(error ? { error } : {}),
    runs: runs.map(serializeRun),
    truncated: runs.some((run) => run.truncated),
  };
}

function getToken() {
  const token = process.env["APIFY_API_TOKEN"];
  if (!token) throw new Error("APIFY_API_TOKEN belum dikonfigurasi");
  return token;
}

function getItemLimit(maxPerQuery, keywordCount) {
  const itemLimit = Math.min(
    Math.max(Number(maxPerQuery) || MAX_ITEMS_PER_KEYWORD, 1),
    MAX_ITEMS_PER_KEYWORD,
  );
  return Math.min(itemLimit, Math.floor(MAX_TOTAL_ITEMS / keywordCount));
}

async function getActorId(token) {
  const payload = await requestApify(`/acts/${ACTOR_ID}`, token, {
    timeoutMs: START_TIMEOUT_MS,
  });
  if (!payload?.data?.id) throw new Error("Apify tidak mengembalikan ID Actor.");
  return payload.data.id;
}

function normalizeResumeRuns(input) {
  if (!Array.isArray(input) || input.length === 0 || input.length > MAX_KEYWORDS) {
    throw new Error(`Jumlah Run ID untuk dilanjutkan harus antara 1 dan ${MAX_KEYWORDS}`);
  }
  const runs = [];
  const runsById = new Map();
  for (const item of input) {
    const keyword = typeof item?.keyword === "string" ? item.keyword.trim() : "";
    if (!keyword || keyword.length > 120) {
      throw new Error("Keyword pada daftar Run ID tidak valid.");
    }
    const requestedStatus = String(item.status || "").toUpperCase();
    const status = KNOWN_STATUSES.has(requestedStatus)
      ? requestedStatus
      : ["NOT_STARTED", "START_ERROR", "POLL_ERROR", "STATUS_UNKNOWN"].includes(requestedStatus)
        ? requestedStatus
        : "STATUS_UNKNOWN";
    const run = {
      keyword,
      runId: null,
      actorId: typeof item.actorId === "string" ? item.actorId.slice(0, 120) : null,
      datasetId:
        typeof item.datasetId === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(item.datasetId)
          ? item.datasetId
          : null,
      status,
      error: typeof item.error === "string" ? item.error.slice(0, 240) : "",
      itemsFetched: Math.max(0, Number(item.itemsFetched) || 0),
      truncated: Boolean(item.truncated),
      datasetStatus: ["pending", "not_fetched", "fetched", "failed"].includes(item.datasetStatus)
        ? item.datasetStatus
        : "not_fetched",
    };
    if (!item.runId) {
      if (!["NOT_STARTED", "START_ERROR", "STATUS_UNKNOWN"].includes(status)) {
        run.status = "STATUS_UNKNOWN";
      }
      if (!run.error && run.status === "STATUS_UNKNOWN") run.error = "Run ID tidak tersedia.";
      runs.push(run);
      continue;
    }
    if (typeof item.runId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(item.runId)) {
      throw new Error("Format Run ID tidak valid.");
    }
    const existing = runsById.get(item.runId);
    if (existing && existing.keyword !== keyword) {
      throw new Error("Run ID yang sama tidak boleh dipasangkan ke keyword berbeda.");
    }
    if (existing) continue;
    run.runId = item.runId;
    runsById.set(item.runId, run);
    runs.push(run);
  }
  return runs;
}

export async function searchNewsWithApify({
  keywords,
  dateFrom,
  dateTo,
  maxPerQuery = MAX_ITEMS_PER_KEYWORD,
}) {
  const token = getToken();
  const normalizedKeywords = validateKeywords(keywords);
  const perKeywordLimit = getItemLimit(maxPerQuery, normalizedKeywords.length);
  const runs = [];
  const articles = [];
  const deadline = Date.now() + MAX_POLL_WINDOW_MS;
  let offset = 0;

  while (offset < normalizedKeywords.length) {
    const activeRunCount = runs.filter(
      (run) => run.runId && !TERMINAL_STATUSES.has(run.status),
    ).length;
    const availableSlots = MAX_CONCURRENT_RUNS - activeRunCount;
    if (availableSlots <= 0 || deadline - Date.now() < START_TIMEOUT_MS) {
      for (const keyword of normalizedKeywords.slice(offset)) {
        runs.push({
          keyword,
          runId: null,
          status: "NOT_STARTED",
          error: "Keyword belum dijalankan karena batas request atau slot Actor tercapai.",
          itemsFetched: 0,
          truncated: false,
          datasetStatus: "not_fetched",
        });
      }
      break;
    }

    const batchKeywords = normalizedKeywords.slice(offset, offset + availableSlots);
    offset += batchKeywords.length;
    const batchRuns = await Promise.all(
      batchKeywords.map(async (keyword) => {
        try {
          return await startRun(keyword, perKeywordLimit, dateFrom, dateTo, token);
        } catch (error) {
          return startFailure(keyword, error);
        }
      }),
    );
    articles.push(
      ...(await collectRunResults(
        batchRuns,
        token,
        perKeywordLimit,
        null,
        deadline,
        () =>
          offset < normalizedKeywords.length &&
          [...runs, ...batchRuns].filter((run) => run.runId && !TERMINAL_STATUSES.has(run.status))
            .length < MAX_CONCURRENT_RUNS,
      )),
    );
    runs.push(...batchRuns);

    if (batchRuns.some((run) => !run.runId && run.status === "STATUS_UNKNOWN")) {
      for (const keyword of normalizedKeywords.slice(offset)) {
        runs.push({
          keyword,
          runId: null,
          status: "NOT_STARTED",
          error: "Keyword belum dijalankan karena hasil pembuatan Actor belum terkonfirmasi.",
          itemsFetched: 0,
          truncated: false,
          datasetStatus: "not_fetched",
        });
      }
      break;
    }
  }

  return createResult(runs, articles);
}

export async function resumeNewsWithApify({
  resumeRuns,
  dateFrom,
  dateTo,
  maxPerQuery = MAX_ITEMS_PER_KEYWORD,
}) {
  const token = getToken();
  const runs = normalizeResumeRuns(resumeRuns);
  const perKeywordLimit = getItemLimit(maxPerQuery, runs.length);
  const deadline = Date.now() + MAX_POLL_WINDOW_MS;
  const articles = [];
  const failedStatuses = new Set(["FAILED", "ABORTED", "TIMED-OUT", "START_ERROR"]);
  const runsToResume = runs.filter(
    (run) =>
      run.runId &&
      !failedStatuses.has(run.status) &&
      !(run.status === "SUCCEEDED" && run.datasetStatus === "fetched"),
  );

  if (runsToResume.length > 0) {
    const runsNeedingStatusCheck = runsToResume.filter((run) => !TERMINAL_STATUSES.has(run.status));
    let actorId = null;
    let canVerifyRuns = true;
    if (runsNeedingStatusCheck.length > 0) {
      try {
        actorId = await getActorId(token);
      } catch (error) {
        canVerifyRuns = false;
        for (const run of runsNeedingStatusCheck) {
          run.status = "POLL_ERROR";
          run.error = errorMessage(error);
        }
      }
    }

    if (canVerifyRuns) {
      for (const run of runsNeedingStatusCheck) run.actorId = actorId;
    }
    const runsToCollect = canVerifyRuns
      ? runsToResume
      : runsToResume.filter((run) => run.status === "SUCCEEDED");
    const hasPendingKeywords = runs.some((run) => !run.runId && run.status === "NOT_STARTED");
    if (runsToCollect.length > 0) {
      articles.push(
        ...(await collectRunResults(
          runsToCollect,
          token,
          perKeywordLimit,
          actorId,
          deadline,
          () =>
            hasPendingKeywords &&
            runs.filter((run) => run.runId && !TERMINAL_STATUSES.has(run.status)).length <
              MAX_CONCURRENT_RUNS,
        )),
      );
    }
  }

  if (runs.some((run) => !run.runId && run.status === "STATUS_UNKNOWN")) {
    return createResult(runs, articles);
  }

  const pendingRuns = runs.filter((run) => !run.runId && run.status === "NOT_STARTED");
  let offset = 0;
  while (offset < pendingRuns.length) {
    const activeRunCount = runs.filter(
      (run) => run.runId && !TERMINAL_STATUSES.has(run.status),
    ).length;
    const availableSlots = MAX_CONCURRENT_RUNS - activeRunCount;
    if (availableSlots <= 0 || deadline - Date.now() < START_TIMEOUT_MS) break;
    const batch = pendingRuns.slice(offset, offset + availableSlots);
    offset += batch.length;
    const startedRuns = await Promise.all(
      batch.map(async (run) => {
        try {
          Object.assign(run, await startRun(run.keyword, perKeywordLimit, dateFrom, dateTo, token));
        } catch (error) {
          Object.assign(run, startFailure(run.keyword, error));
        }
        return run;
      }),
    );
    const runsWithIds = startedRuns.filter((run) => run.runId);
    if (runsWithIds.length > 0) {
      articles.push(
        ...(await collectRunResults(runsWithIds, token, perKeywordLimit, null, deadline)),
      );
    }
    if (startedRuns.some((run) => !run.runId && run.status === "STATUS_UNKNOWN")) break;
  }

  return createResult(runs, articles);
}
