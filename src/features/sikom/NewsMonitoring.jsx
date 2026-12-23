import { articleNeedsToneAnalysis, hasClassifiedTone, articleNeedsReview, toneStatusLabel, summarizeToneBatch } from "@/lib/tone-analysis";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "@/lib/navigation";
import { base44 } from "@/api/base44Client";
import { Toaster } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Search,
  Save,
  X,
  Plus,
  Loader2,
  CheckCircle2,
  Newspaper,
  ThumbsUp,
  Minus,
  ThumbsDown,
  Filter,
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Pencil,
  FileText,
  FileSpreadsheet,
  FileType,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import PageHeader from "@/components/sikom/PageHeader";
import StatCard from "@/components/sikom/StatCard";
import ToneBadge from "@/components/sikom/ToneBadge";
import EmptyState from "@/components/sikom/EmptyState";
import NewsDetailDialog, { METRICS } from "@/components/sikom/NewsDetailDialog";
import ConfirmDialog from "@/components/sikom/ConfirmDialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  Tooltip,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  BarChart,
  Bar,
} from "recharts";
import { logAudit } from "@/lib/audit";
import { exportPDF, exportXLSX, exportDOCX } from "@/lib/exporter";
import { toast } from "sonner";
import { isPublicArticleUrl, normalizeArticleUrl } from "@/lib/news-discovery";
import {
  formatAngkaID,
  formatPersenID,
  formatTanggalID,
  formatTanggalShortID,
  periodePreset,
  effectiveTone,
  toneLabel,
  confidenceLevel,
  dayKey,
} from "@/lib/sikom";

const TONE_COLORS = {
  Positive: "var(--success)",
  Neutral: "var(--muted-foreground)",
  Negative: "var(--destructive)",
};
const TABS = [
  { key: "search", label: "Pencarian Berita" },
  { key: "results", label: "Hasil Berita" },
  { key: "tone", label: "Analisis Tone" },
  { key: "stats", label: "Statistik Media" },
  { key: "report", label: "Laporan" },
];

const STEPS = [
  "Menyiapkan pencarian",
  "Mengambil artikel",
  "Mendeteksi duplikat",
  "Mengklasifikasikan tone lokal",
  "Menyimpan hasil klasifikasi",
  "Selesai",
];

const DEFAULT_SEARCH_KEYWORDS = [
  "RSUP H. Adam Malik",
  "Adam Malik Medan",
  "Rumah Sakit Adam Malik",
  "RS Adam Malik",
  "Direktur RS H Adam Malik",
];

function dateInputValue(value) {
  const date = new Date(value);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getSearchDateRange(period, awal, akhir) {
  if (period === "custom") return { awal, akhir };
  const range = periodePreset(period);
  return {
    awal: dateInputValue(range.awal),
    akhir: dateInputValue(range.akhir),
  };
}

function isValidSearchDateRange({ awal, akhir }) {
  return !awal || !akhir || awal <= akhir;
}

function hasAnalyzableText(article) {
  return Boolean(
    String(article?.isi || "").trim() ||
    String(article?.judul || "").trim() ||
    String(article?.ringkasan || article?.summary || article?.deskripsi || "").trim(),
  );
}

function formatAnalysisReason(article) {
  const tone = effectiveTone(article);
  const rawReason = String(
    article?.tone_analysis_reason || article?.ai_raw_result?.reason || "",
  ).trim();
  if (!tone && /minimal\s*200\s*karakter/i.test(rawReason)) {
    return "Belum dianalisis; siap diklasifikasikan dengan aturan lokal.";
  }
  if (rawReason) return rawReason;
  if (!tone && !hasAnalyzableText(article)) {
    return "Isi dan judul tidak tersedia untuk dianalisis.";
  }
  return "";
}

function mergeToneAnalysisResults(articles, analysisResults) {
  const resultsById = new Map((analysisResults || []).map((result) => [result.id, result]));
  return articles.map((article) => {
    const result = resultsById.get(article.id);
    if (!result) return article;
    return {
      ...article,
      ...(result.tone ? { tone: result.tone } : {}),
      ...(result.confidence_score != null ? { confidence_score: result.confidence_score } : {}),
      ...(result.analisis_isi ? { analisis_isi: result.analisis_isi } : {}),
      ...(Array.isArray(result.topik) ? { topik: result.topik } : {}),
      ...(result.ai_raw_result ? { ai_raw_result: result.ai_raw_result } : {}),
      ...(result.tone_reviewed ? { tone_reviewed: true } : {}),
      ...(result.tone_final ? { tone_final: result.tone_final } : {}),
      tone_analysis_status: result.status,
      tone_analysis_reason: result.reason || result.ai_raw_result?.reason || "",
    };
  });
}

const CRAWL_RETRY_STORAGE_KEY = "sikom.news-monitoring.crawl-retry";
const APIFY_RESUME_STORAGE_KEY = "sikom.news-monitoring.apify-resume";
const APIFY_RESUME_VERSION = 2;
const RETRYABLE_CRAWL_STATUSES = new Set([
  "failed",
  "waiting_for_configuration",
  "access_denied",
  "rate_limited",
  "upstream_error",
  "timeout",
  "too_large",
  "extraction_failed",
  "summary_only",
]);
const RESUMABLE_APIFY_STATUSES = new Set([
  "RUNNING",
  "POLL_ERROR",
  "STATUS_UNKNOWN",
  "READY",
  "ABORTING",
  "TIMING-OUT",
]);
const FAILED_CRAWL_STATUSES = new Set([
  "access_denied",
  "rate_limited",
  "upstream_error",
  "timeout",
  "too_large",
  "extraction_failed",
  "failed",
  "save_failed",
  "save_unverified",
]);
const INCOMPLETE_DISCOVERY_STATUSES = new Set([
  ...FAILED_CRAWL_STATUSES,
  "not_crawled",
  "waiting_for_configuration",
  "summary_only",
]);

function apifyRunsFromResult(result) {
  return (
    result?.providers?.find((provider) => provider.name === "Apify Google News")?.keywords || []
  );
}

function resumableApifyRuns(result) {
  return apifyRunsFromResult(result).filter(
    (run) =>
      (run.runId &&
        (RESUMABLE_APIFY_STATUSES.has(run.status) ||
          (run.status === "SUCCEEDED" && run.datasetStatus !== "fetched"))) ||
      (!run.runId && run.status === "NOT_STARTED"),
  );
}

function hasUnconfirmedApifyStart(result) {
  return apifyRunsFromResult(result).some((run) => !run.runId && run.status === "STATUS_UNKNOWN");
}

function hasPersistableApifyState(result) {
  return resumableApifyRuns(result).length > 0 || hasUnconfirmedApifyStart(result);
}

function createUnconfirmedApifyResult(keywords = [], reason) {
  return {
    status: "unknown",
    apifyResumeUnavailable: true,
    providers: [
      {
        name: "Apify Google News",
        status: "unknown",
        found: 0,
        error: reason,
        keywords: keywords.map((keyword) => ({
          keyword,
          runId: null,
          status: "STATUS_UNKNOWN",
          datasetStatus: "not_fetched",
          error: reason,
          itemsFetched: 0,
        })),
      },
    ],
    articles: [],
    found: 0,
    crawled: 0,
    created: 0,
    skipped: 0,
    failed: 0,
  };
}

function saveApifyRequestState(request) {
  if (typeof window === "undefined") return false;
  try {
    window.sessionStorage.setItem(
      APIFY_RESUME_STORAGE_KEY,
      JSON.stringify({ version: APIFY_RESUME_VERSION, state: "request_in_flight", request }),
    );
    return true;
  } catch (error) {
    console.warn(
      "Status awal pencarian Apify tidak dapat disimpan di sesi browser.",
      error?.message,
    );
    return false;
  }
}

function saveApifyResumeState(request, result) {
  if (typeof window === "undefined") return false;
  try {
    if (!hasPersistableApifyState(result)) {
      window.sessionStorage.removeItem(APIFY_RESUME_STORAGE_KEY);
      return true;
    }
    window.sessionStorage.setItem(
      APIFY_RESUME_STORAGE_KEY,
      JSON.stringify({ version: APIFY_RESUME_VERSION, state: "resume_pending", request, result }),
    );
    return true;
  } catch (error) {
    console.warn("Status pencarian Apify tidak dapat disimpan di sesi browser.", error?.message);
    return false;
  }
}

function readApifyResumeState() {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.sessionStorage.getItem(APIFY_RESUME_STORAGE_KEY);
    if (!stored) return null;
    const value = JSON.parse(stored);
    const requestValid =
      Array.isArray(value.request?.keywords) &&
      value.request.keywords.length > 0 &&
      value.request.keywords.length <= 50 &&
      value.request.keywords.every(
        (keyword) => typeof keyword === "string" && keyword.trim().length > 0,
      );
    if (value?.version === APIFY_RESUME_VERSION && value.state === "request_in_flight") {
      return requestValid
        ? { request: value.request, requestInFlight: true }
        : { blocked: true, error: "Status request Apify yang tersimpan tidak valid." };
    }
    if (
      ![1, APIFY_RESUME_VERSION].includes(value?.version) ||
      !requestValid ||
      !Array.isArray(value.result?.providers) ||
      !hasPersistableApifyState(value.result)
    ) {
      return { blocked: true, error: "Status pencarian Apify tersimpan tidak lengkap." };
    }
    return { request: value.request, result: value.result };
  } catch (error) {
    console.warn("Status pencarian Apify tidak dapat dipulihkan.", error?.message);
    return { blocked: true, error: "Status pencarian Apify tidak dapat dibaca." };
  }
}

function mergeDiscoveryResults(previous, next) {
  if (!previous) return next;

  const providerByName = new Map(
    (previous.providers || []).map((provider) => [provider.name, provider]),
  );
  for (const provider of next.providers || []) {
    if (provider.name === "Apify Google News") {
      const previousRuns = providerByName.get(provider.name)?.keywords || [];
      const resumedRuns = provider.keywords || [];
      const runsByKeyword = new Map(previousRuns.map((run) => [run.keyword, run]));
      for (const run of resumedRuns) runsByKeyword.set(run.keyword, run);
      const keywords = [...runsByKeyword.values()];
      providerByName.set(provider.name, {
        ...providerByName.get(provider.name),
        ...provider,
        found: keywords.reduce((total, run) => total + (Number(run.itemsFetched) || 0), 0),
        keywords,
      });
    } else {
      providerByName.set(provider.name, provider);
    }
  }

  const articlesByUrl = new Map();
  for (const article of [...(previous.articles || []), ...(next.articles || [])]) {
    const key =
      normalizeArticleUrl(article.url) || `${article.provider || ""}:${article.title || ""}`;
    const existing = articlesByUrl.get(key);
    if (!existing || article.status === "saved" || existing.status !== "saved") {
      articlesByUrl.set(key, article);
    }
  }
  const articles = [...articlesByUrl.values()];
  const providers = [...providerByName.values()];
  const hasRunningProvider = providers.some((provider) => provider.status === "running");
  const hasUnknownProvider = providers.some((provider) => provider.status === "unknown");
  const hasSuccessfulProvider = providers.some((provider) =>
    ["completed", "partial"].includes(provider.status),
  );
  const hasIncompleteProvider = providers.some((provider) =>
    ["partial", "failed", "unknown"].includes(provider.status),
  );
  const hasIncompleteArticle = articles.some((article) =>
    INCOMPLETE_DISCOVERY_STATUSES.has(article.status),
  );
  const status = hasRunningProvider
    ? "running"
    : hasUnknownProvider && !hasSuccessfulProvider
      ? "unknown"
      : hasIncompleteProvider || hasIncompleteArticle
        ? "partial"
        : "completed";
  const countStatus = (value) => articles.filter((article) => article.status === value).length;

  return {
    ...previous,
    ...next,
    status,
    ...(status === "completed" ? { error: undefined } : { error: next.error || previous.error }),
    providers,
    articles,
    found: articles.length,
    crawled: articles.filter((article) => article.contentExtracted === true).length,
    created: countStatus("saved"),
    skipped: countStatus("duplicate"),
    failed: articles.filter((article) => FAILED_CRAWL_STATUSES.has(article.status)).length,
    irrelevant: countStatus("irrelevant"),
    outOfRange: countStatus("out_of_range"),
    dateUnverified: countStatus("date_unverified"),
    summaryOnly: countStatus("summary_only"),
    waitingForConfiguration: countStatus("waiting_for_configuration"),
  };
}

function retryableCrawlCandidates(articles = []) {
  return articles
    .filter((article) => RETRYABLE_CRAWL_STATUSES.has(article.status))
    .slice(0, 10)
    .map((article) => ({
      title: article.title,
      mediaName: article.mediaName,
      url: article.url,
      provider: article.provider,
      publishedAt: article.publishedAt,
      discoveredAt: article.discoveredAt,
      status: article.status,
    }));
}

function saveCrawlRetryState(request, articles) {
  if (typeof window === "undefined") return false;
  const candidates = retryableCrawlCandidates(articles);
  try {
    if (candidates.length === 0) {
      window.sessionStorage.removeItem(CRAWL_RETRY_STORAGE_KEY);
      return true;
    }
    window.sessionStorage.setItem(
      CRAWL_RETRY_STORAGE_KEY,
      JSON.stringify({ version: 1, request, candidates }),
    );
    return true;
  } catch (error) {
    console.warn("Kandidat crawling ulang tidak dapat disimpan di sesi browser.", error?.message);
    return false;
  }
}

function readCrawlRetryState() {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.sessionStorage.getItem(CRAWL_RETRY_STORAGE_KEY);
    if (!stored) return null;
    const value = JSON.parse(stored);
    const request = value?.request;
    const candidates = Array.isArray(value?.candidates)
      ? value.candidates
          .filter(
            (candidate) =>
              RETRYABLE_CRAWL_STATUSES.has(candidate?.status) &&
              typeof candidate?.url === "string" &&
              isPublicArticleUrl(normalizeArticleUrl(candidate.url)),
          )
          .slice(0, 10)
      : [];
    if (
      value?.version !== 1 ||
      !Array.isArray(request?.keywords) ||
      request.keywords.length === 0 ||
      candidates.length === 0
    ) {
      window.sessionStorage.removeItem(CRAWL_RETRY_STORAGE_KEY);
      return null;
    }
    return { request, candidates };
  } catch (error) {
    console.warn("Kandidat crawling ulang di sesi browser tidak dapat dipulihkan.", error?.message);
    return null;
}
}



/* ============ TONE VIEW ============ */
function ToneView({
  results,
  toneStats,
  awal,
  akhir,
  unanalysedCount,
  outOfScopeUnanalysedCount = 0,
  needsReviewCount = 0,
  analysisLoading,
  disabled,
  onClassifyNext,
  onRetry,
}) {
  const dominant = Object.entries(toneStats).sort((a, b) => b[1] - a[1])[0];
  const donutData = [
    { name: "Positif", value: toneStats.Positive, key: "Positive" },
    { name: "Netral", value: toneStats.Neutral, key: "Neutral" },
    { name: "Negatif", value: toneStats.Negative, key: "Negative" },
  ].filter((d) => d.value > 0);

  const trend = useMemo(() => {
    const map = {};
    results.forEach((a) => {
      const tone = effectiveTone(a);
      if (!["Positive", "Neutral", "Negative"].includes(tone)) return;
      const k = dayKey(a.tanggal);
      map[k] = map[k] || { Positive: 0, Neutral: 0, Negative: 0 };
      map[k][tone]++;
    });
    return Object.entries(map)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([k, v]) => ({ date: formatTanggalShortID(k), ...v }));
  }, [results]);

  const classifyButton = (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onClassifyNext}
      disabled={disabled || analysisLoading}
    >
      {analysisLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
      {analysisLoading ? "Mengklasifikasikan..." : "Klasifikasi lokal (maks. 10)"}
    </Button>
  );

  if (results.length === 0)
    return (
      <div className="space-y-3">
        <EmptyState
          icon={Minus}
          title="Belum ada data tone."
          description="Klasifikasikan batch artikel historis dari database atau jalankan pencarian berita."
        />
        <div className="flex justify-center">{classifyButton}</div>
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
          <p>
            Belum dianalisis: <strong>{formatAngkaID(unanalysedCount)}</strong>
          </p>
          {outOfScopeUnanalysedCount > 0 && (
            <p>
              Di luar filter: <strong>{formatAngkaID(outOfScopeUnanalysedCount)}</strong>
            </p>
          )}
          <p>
            Perlu review: <strong>{formatAngkaID(needsReviewCount)}</strong>
          </p>
        </div>
        {classifyButton}
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        <StatCard icon={Newspaper} label="Total Berita" value={formatAngkaID(results.length)} />
        <StatCard
          icon={ThumbsUp}
          label="Positif"
          value={formatAngkaID(toneStats.Positive)}
          tone="positive"
        />
        <StatCard
          icon={Minus}
          label="Netral"
          value={formatAngkaID(toneStats.Neutral)}
          tone="neutral"
        />
        <StatCard
          icon={ThumbsDown}
          label="Negatif"
          value={formatAngkaID(toneStats.Negative)}
          tone="negative"
        />
        <StatCard
          icon={Filter}
          label="Tone Dominan"
          value={dominant && dominant[1] > 0 ? toneLabel(dominant[0]) : "N/A"}
        />
        <StatCard
          icon={AlertCircle}
          label="Belum dianalisis"
          value={formatAngkaID(unanalysedCount)}
        />
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Status analisis sesuai filter</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">Belum pernah dianalisis: {results.filter(a => !hasClassifiedTone(a) && !a.ai_raw_result?.classificationAttempted).length} Â· Siap antrean: {results.filter(articleNeedsToneAnalysis).length} Â· Unclassified: {results.filter(a => a.ai_raw_result?.status === "unclassified" && !hasClassifiedTone(a)).length} Â· Konten tidak tersedia: {results.filter(a => a.ai_raw_result?.status === "no_content" && !hasClassifiedTone(a)).length}</p>
          {results.filter(a => !hasClassifiedTone(a) || articleNeedsReview(a)).map(a => (
            <div key={a.id} data-testid={`tone-article-${a.id}`} className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
              <div className="min-w-0 flex-1"><p className="font-medium text-sm">{a.judul}</p><p className="text-xs text-warning">{toneStatusLabel(a)}{effectiveTone(a) ? ` Â· ${effectiveTone(a)}` : ""}</p><p className="text-xs text-muted-foreground">{formatAnalysisReason(a)}</p></div>
              {!hasClassifiedTone(a) && !a.tone_reviewed && !a.tone_final && <Button variant="outline" size="sm" disabled={analysisLoading || disabled} onClick={() => onRetry(a)}>Analisis ulang</Button>}
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Komposisi Tone</CardTitle>
          </CardHeader>
          <CardContent>
            {donutData.length ? (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={donutData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={2}
                  >
                    {donutData.map((d) => (
                      <Cell key={d.key} fill={TONE_COLORS[d.key]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[280px] flex items-center justify-center text-muted-foreground">
                Belum ada data.
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tren Tone Berdasarkan Waktu</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={trend} margin={{ left: -20, right: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="Positive"
                  name="Positif"
                  stackId="1"
                  stroke={TONE_COLORS.Positive}
                  fill={TONE_COLORS.Positive}
                  fillOpacity={0.5}
                />
                <Area
                  type="monotone"
                  dataKey="Neutral"
                  name="Netral"
                  stackId="1"
                  stroke={TONE_COLORS.Neutral}
                  fill={TONE_COLORS.Neutral}
                  fillOpacity={0.5}
                />
                <Area
                  type="monotone"
                  dataKey="Negative"
                  name="Negatif"
                  stackId="1"
                  stroke={TONE_COLORS.Negative}
                  fill={TONE_COLORS.Negative}
                  fillOpacity={0.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function NewsMonitoring() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "search";
  const setTab = (t) => setParams({ tab: t }, { replace: true });

  const [keywords, setKeywords] = useState(DEFAULT_SEARCH_KEYWORDS);
  const [keywordDB, setKeywordDB] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [mediaSources, setMediaSources] = useState([]);
  const [mediaIds, setMediaIds] = useState([]);
  const [awal, setAwal] = useState("");
  const [akhir, setAkhir] = useState("");
  const [preset, setPreset] = useState("30_hari");
  const [newKw, setNewKw] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [showSaveTpl, setShowSaveTpl] = useState(false);
  const [progress, setProgress] = useState({ active: false, step: -1, log: [] });
  const [results, setResults] = useState([]);
  const [searched, setSearched] = useState(false);
  const [integrationStatus, setIntegrationStatus] = useState("Belum terhubung");
  const [apifyStatus, setApifyStatus] = useState(null);
  const [discoveryLoading, setDiscoveryLoading] = useState(false);
  const [discoveryError, setDiscoveryError] = useState("");
  const [discoveryResult, setDiscoveryResult] = useState(null);
  const [discoveryMode, setDiscoveryMode] = useState("both");
  const [apifyResumeBlocked, setApifyResumeBlocked] = useState(false);
  const [apifyResumeStateLoaded, setApifyResumeStateLoaded] = useState(false);
  const [toneAnalysisLoading, setToneAnalysisLoading] = useState(false);
  const pipelineLock = useRef(false);
  const toneAnalysisLock = useRef(false);
  const toneAnalysisLoadingRef = useRef(false);
  const discoveryLoadingRef = useRef(false);
  const progressActiveRef = useRef(false);
  toneAnalysisLoadingRef.current = toneAnalysisLoading;
  discoveryLoadingRef.current = discoveryLoading;
  progressActiveRef.current = progress.active;
  const apifyRequestRef = useRef(null);
  useEffect(() => {
    if (tab !== "tone") return;
    let cancelled = false;
    base44.entities.NewsArticle.listAll("-tanggal").then((articles) => {
      if (!cancelled) setResults(articles);
    }).catch(() => toast.error("Data analisis tidak dapat dimuat. Coba buka tab Analisis Tone lagi."));
    return () => { cancelled = true; };
  }, [tab]);

  useEffect(() => {
    const range = getSearchDateRange("30_hari");
    setAwal(range.awal);
    setAkhir(range.akhir);
  }, []);

  useEffect(() => {
    const apifyState = readApifyResumeState();
    setApifyResumeStateLoaded(true);
    if (apifyState) {
      if (apifyState.blocked || apifyState.requestInFlight) {
        const request = apifyState.request || null;
        if (request) {
          apifyRequestRef.current = request;
          setKeywords(request.keywords);
          setAwal(request.dateFrom || "");
          setAkhir(request.dateTo || "");
        }
        const reason =
          apifyState.error ||
          "Request sebelumnya terhenti sebelum Run ID diterima. Actor mungkin sudah dibuat dan statusnya tidak dapat dipastikan.";
        setApifyResumeBlocked(true);
        setDiscoveryMode("apify");
        setDiscoveryResult(createUnconfirmedApifyResult(request?.keywords, reason));
        setApifyStatus({
          active: false,
          msg: "Status pencarian belum terkonfirmasi; pencarian baru diblokir demi mencegah Actor duplikat.",
        });
        return;
      }
      apifyRequestRef.current = apifyState.request;
      setKeywords(apifyState.request.keywords);
      setAwal(apifyState.request.dateFrom || "");
      setAkhir(apifyState.request.dateTo || "");
      setPreset(
        [
          "30_hari",
          "hari_ini",
          "minggu_ini",
          "bulan_ini",
          "tahun_ini",
          "90_hari",
          "custom",
        ].includes(apifyState.request.period)
          ? apifyState.request.period
          : "custom",
      );
      setDiscoveryMode("apify");
      setDiscoveryResult({ ...apifyState.result, resumeRestored: true });
      setApifyResumeBlocked(hasUnconfirmedApifyStart(apifyState.result));
      setApifyStatus({
        active: false,
        msg: `${resumableApifyRuns(apifyState.result).length} keyword menunggu kelanjutan`,
      });
      return;
    }

    const stored = readCrawlRetryState();
    if (!stored) return;
    apifyRequestRef.current = stored.request;
    const waitingForConfiguration = stored.candidates.filter(
      (candidate) => candidate.status === "waiting_for_configuration",
    ).length;
    setDiscoveryResult({
      retryableRestored: true,
      status: "partial",
      found: stored.candidates.length,
      crawled: 0,
      created: 0,
      skipped: 0,
      failed: stored.candidates.length - waitingForConfiguration,
      waitingForConfiguration,
      articles: stored.candidates,
    });
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [kw, tpl, ms] = await Promise.all([
          base44.entities.Keyword.list(),
          base44.entities.KeywordTemplate.list(),
          base44.entities.MediaSource.list(),
        ]);
        setKeywordDB(kw || []);
        setTemplates(tpl || []);
        setMediaSources((ms || []).filter((m) => m.tipe_media === "Media Online"));
        const activeKeywords = (kw || [])
          .filter((k) => k.status === "Active")
          .map((k) => k.keyword);
        setKeywords(
          apifyRequestRef.current?.keywords || [
            ...new Set([...DEFAULT_SEARCH_KEYWORDS, ...activeKeywords]),
          ],
        );
      } catch (e) {
        console.error(e);
      }
    })();
  }, []);

  const addKeyword = (val) => {
    const v = (val || "").trim();
    if (!v) return;
    setKeywords((prev) => (prev.includes(v) ? prev : [...prev, v]));
    setNewKw("");
  };
  const removeKeyword = (k) => setKeywords((prev) => prev.filter((x) => x !== k));

  const toggleMedia = (id) =>
    setMediaIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const saveTemplate = async () => {
    if (!templateName.trim() || keywords.length === 0) return;
    try {
      await base44.entities.KeywordTemplate.create({
        nama_template: templateName.trim(),
        keywords,
      });
      await logAudit("Simpan Template Keyword", {
        entity_type: "KeywordTemplate",
        detail: templateName.trim(),
      });
      setTemplates(await base44.entities.KeywordTemplate.list());
      setShowSaveTpl(false);
      setTemplateName("");
    } catch (e) {
      console.error(e);
    }
  };
  const loadTemplate = (id) => {
    const t = templates.find((t) => t.id === id);
    if (t) setKeywords(t.keywords || []);
  };

  const runSearch = async (
    extraArticleIds = [],
    { analyzeSavedOnly = false, skipToneAnalysis = false } = {},
  ) => {
    if (keywords.length === 0) return;
    const dateRange = getSearchDateRange(preset, awal, akhir);
    if (!isValidSearchDateRange(dateRange)) {
      toast.error("Tanggal awal tidak boleh melebihi tanggal akhir.");
      return;
    }
    setProgress({ active: true, step: 0, log: [STEPS[0]] });
    setSearched(true);
    try {
      // Step 1: ambil artikel dari DB (arsip Supabase/Lovable, tidak memanggil Apify)
      setProgress((p) => ({ ...p, step: 1, log: [...p.log, STEPS[1]] }));
      const recent = await base44.entities.NewsArticle.listAll("-tanggal");
      const extras = await Promise.all(
        extraArticleIds.map((id) => base44.entities.NewsArticle.get(id)),
      );
      const all = [
        ...new Map(
          [...(recent || []), ...extras].filter(Boolean).map((article) => [article.id, article]),
        ).values(),
      ];
      const awalISO = dateRange.awal + "T00:00:00",
        akhirISO = dateRange.akhir + "T23:59:59";
      let filtered = (all || []).filter((a) => {
        const t = new Date(a.tanggal).getTime();
        if (t < new Date(awalISO).getTime() || t > new Date(akhirISO).getTime()) return false;
        if (mediaIds.length && !mediaIds.includes(a.media_source_id)) return false;
        return true;
      });
      // keyword match
      const kwLower = keywords.map((k) => k.toLowerCase());
      filtered = filtered.filter((a) => {
        const hay = (
          (a.judul || "") +
          " " +
          (a.isi || "") +
          " " +
          (a.kata_kunci || []).join(" ")
        ).toLowerCase();
        return kwLower.some((k) => hay.includes(k));
      });

      // Step 2: deduplikasi
      setProgress((p) => ({ ...p, step: 2, log: [...p.log, STEPS[2]] }));
      const urlGroups = {};
      filtered.forEach((a) => {
        const key = (a.url || "").replace(/[^a-z0-9]/gi, "").toLowerCase() || a.judul.toLowerCase();
        if (!urlGroups[key]) urlGroups[key] = [];
        urlGroups[key].push(a);
      });
      const deduped = [];
      Object.values(urlGroups).forEach((group) => {
        group.forEach((a, i) => {
          deduped.push({ ...a, is_duplicate: i > 0, duplicate_group_id: group[0].id });
        });
      });

      // Step 3-5: local tone classification untuk artikel yang baru disimpan (hanya jika tidak di-skip)
      if (!skipToneAnalysis) {
        const needAnalysis = deduped.filter(
          (article) => !article.is_duplicate && articleNeedsToneAnalysis(article),
        );
        const savedIdSet = new Set(extraArticleIds);
        const analysisBatch = needAnalysis.filter((a) => !analyzeSavedOnly || savedIdSet.has(a.id));
        setProgress((p) => ({ ...p, step: 3, log: [...p.log, STEPS[3]] }));
        if (analysisBatch.length > 0) {
          for (let i = 0; i < analysisBatch.length; i += 10) {
            const batch = analysisBatch.slice(i, i + 10);
            try {
              const res = await base44.functions.invoke("analyzeNewsTone", {
                article_ids: batch.map((article) => article.id),
              });
              const data = res?.data || res;
              if (data?.error) throw new Error(data.error);
              const resultsArr = Array.isArray(data?.results) ? data.results : [];
              const returnedIds = new Set(resultsArr.map((result) => result.id));
              const completeResults = [
                ...resultsArr,
                ...batch
                  .filter((article) => !returnedIds.has(article.id))
                  .map((article) => ({
                    id: article.id,
                    status: "failed",
                    reason: "Server tidak mengembalikan status klasifikasi untuk artikel ini.",
                  })),
              ];
              const merged = mergeToneAnalysisResults(batch, completeResults);
              for (const article of merged) {
                const idx = deduped.findIndex((entry) => entry.id === article.id);
                if (idx >= 0) deduped[idx] = article;
              }
            } catch (e) {
              const reason = e?.message || "Klasifikasi lokal gagal dijalankan.";
              for (const article of batch) {
                const idx = deduped.findIndex((entry) => entry.id === article.id);
                if (idx >= 0) {
                  deduped[idx] = {
                    ...deduped[idx],
                    tone_analysis_status: "failed",
                    tone_analysis_reason: reason,
                  };
                }
              }
            }
          }
        }
        const toneFailures = deduped.filter(
          (article) =>
            article.tone_analysis_status === "failed" ||
            article.tone_analysis_status === "save_failed",
        ).length;
        if (toneFailures > 0) {
          toast.error(`${toneFailures} hasil klasifikasi tone gagal diproses atau disimpan.`);
        }
      }
      setProgress((p) => ({ ...p, step: 4, log: [...p.log, STEPS[4]] }));
      setProgress((p) => ({ ...p, step: 5, log: [...p.log, STEPS[5]] }));

      // Simpan MonitoringReport
      try {
        const me = await base44.auth.me();
        await base44.entities.MonitoringReport.create({
          user_id: me?.id || "",
          jenis_monitoring: "Media Online",
          tanggal_awal: dateRange.awal,
          tanggal_akhir: dateRange.akhir,
          media_ids: mediaIds,
          keywords,
          total_data: deduped.filter((a) => !a.is_duplicate).length,
          status: "Completed",
        });
        await logAudit("Pencarian Monitoring Berita", {
          entity_type: "MonitoringReport",
          detail: `${keywords.length} keyword, ${deduped.length} artikel`,
        });
      } catch (e) {
        console.warn(e);
      }

      setResults(deduped);
      setTimeout(() => setProgress({ active: false, step: -1, log: [] }), 800);
      setTab("results");
    } catch (e) {
      console.error(e);
      setProgress({ active: false, step: -1, log: [] });
    }
  };

  const runDiscovery = async (mode, continuationItems = []) => {
    const isResume = mode === "resume";
    const isRetry = mode === "retry_crawl";
    let apifyStateReceived = isResume || isRetry;
    let apifyResumePersistenceAvailable = true;
    const searchDateRange = getSearchDateRange(preset, awal, akhir);
    if (!apifyResumeStateLoaded) return;
    if (!isResume && !isRetry && apifyResumeBlocked) {
      toast.error(
        "Status pencarian Apify sebelumnya belum terkonfirmasi. Periksa Apify secara manual sebelum memulai pencarian baru.",
      );
      return;
    }
    if (!isResume && !isRetry && resumableApifyRuns(discoveryResult).length > 0) {
      toast.info("Lanjutkan pemeriksaan keyword yang tertunda sebelum memulai pencarian baru.");
      return;
    }
    if (!isResume && !isRetry && !isValidSearchDateRange(searchDateRange)) {
      toast.error("Tanggal awal tidak boleh melebihi tanggal akhir.");
      return;
    }
    if (
      (!isResume && !isRetry && keywords.length === 0) ||
      (isResume && !apifyRequestRef.current) ||
      (isRetry && !apifyRequestRef.current) ||
      pipelineLock.current ||
      toneAnalysisLock.current ||
      progress.active
    ) {
      return;
    }
    pipelineLock.current = true;
    setDiscoveryLoading(true);
    setDiscoveryMode(mode);
    setDiscoveryError("");
    if (!isResume && !isRetry) setDiscoveryResult(null);
    if (mode === "apify" || isResume || isRetry) {
      setApifyStatus({
        active: true,
        msg: isRetry
          ? "Mengulang crawling kandidat yang sudah ditemukan; pencarian berita tidak dijalankan…"
          : "Menjalankan Apify Google News Scraper…",
      });
    }
    try {
      if (!isResume && !isRetry) {
        apifyRequestRef.current = {
          keywords: [...keywords],
          dateFrom: searchDateRange.awal,
          dateTo: searchDateRange.akhir,
          maxArticles: 10,
          maxPerQuery: 10,
          period: preset,
        };
        if (!saveApifyRequestState(apifyRequestRef.current)) {
          const message =
            "Browser tidak dapat menyimpan penanda resume. Request pencarian tidak dikirim agar Run ID tidak hilang.";
          setDiscoveryError(message);
          toast.error(message);
          return;
        }
      }
      const operation = mode === "both" ? "discoverNews" : "fetchNewsFromApify";
      const requestBody = isResume
        ? { ...apifyRequestRef.current, resumeRuns: continuationItems }
        : isRetry
          ? { ...apifyRequestRef.current, retryCandidates: continuationItems }
          : {
              keywords,
              dateFrom: searchDateRange.awal,
              dateTo: searchDateRange.akhir,
              maxArticles: 10,
              maxPerQuery: 10,
            };
      const response = await base44.functions.invoke(operation, requestBody);
      const data = response?.data || response;
      const mergedData = isResume ? mergeDiscoveryResults(discoveryResult, data) : data;
      const retryCandidates = retryableCrawlCandidates(mergedData?.articles || []);
      const retryStateSaved =
        !mergedData?.error &&
        Array.isArray(mergedData?.articles) &&
        saveCrawlRetryState(apifyRequestRef.current, mergedData.articles);
      if (!isRetry && Array.isArray(data?.providers)) {
        apifyStateReceived = data.providers.some(
          (provider) => provider.name === "Apify Google News",
        );
        if (apifyStateReceived) {
          apifyResumePersistenceAvailable = saveApifyResumeState(
            apifyRequestRef.current,
            mergedData,
          );
          setApifyResumeBlocked(hasUnconfirmedApifyStart(mergedData));
        }
      }
      const resultForDisplay = {
        ...mergedData,
        ...(isResume ? { resumeRestored: false } : {}),
        ...(!apifyResumePersistenceAvailable ? { apifyResumePersistenceUnavailable: true } : {}),
        ...(retryCandidates.length > 0 && !retryStateSaved
          ? { retryPersistenceUnavailable: true }
          : {}),
      };
      setDiscoveryResult(resultForDisplay);
      if (!isRetry && !apifyStateReceived) {
        throw new Error("Respons pencarian tidak memuat status Apify yang dapat dipulihkan.");
      }
      if (data?.error) throw new Error(data.error);
      const savedIds = (data?.articles || [])
        .filter((article) => article.status === "saved" && article.id)
        .map((article) => article.id);
      if (mode === "apify" || isResume) {
        const apifyProvider = data.providers?.find(
          (provider) => provider.name === "Apify Google News",
        );
        setIntegrationStatus(
          apifyProvider?.status === "running"
            ? "Belum selesai (Apify)"
            : apifyProvider?.status === "failed"
              ? "Gagal (Apify)"
              : apifyProvider?.status === "partial"
                ? "Terhubung sebagian (Apify)"
                : apifyProvider?.status === "completed"
                  ? "Terhubung (Apify)"
                  : "Status tidak diketahui (Apify)",
        );
        const apifyCompletionMessage =
          apifyProvider?.status === "running"
            ? " Â· proses belum selesai; hasil belum lengkap"
            : apifyProvider?.status === "partial"
              ? " Â· hasil parsial; tidak semua keyword selesai"
              : apifyProvider?.status === "unknown"
                ? " Â· status tidak dapat diverifikasi; hasil belum lengkap"
                : "";
        setApifyStatus({
          active: false,
          msg: `${data.created || 0} tersimpan Â· ${data.skipped || 0} duplikat Â· ${data.failed || 0} gagal Â· ${data.dateUnverified || 0} tanpa tanggal dari ${data.found || 0} ditemukan${apifyCompletionMessage}`,
        });
        await logAudit(isResume ? "Lanjutkan Sinkronisasi Apify" : "Sinkronisasi Apify", {
          entity_type: "NewsArticle",
          detail: `${data.created || 0} artikel baru`,
        });
      } else if (isRetry) {
        setApifyStatus({
          active: false,
          msg: `${data.crawled || 0} berhasil di-crawl Â· ${data.created || 0} disimpan Â· ${data.skipped || 0} duplikat Â· ${data.failed || 0} gagal Â· ${data.waitingForConfiguration || 0} menunggu konfigurasi`,
        });
        await logAudit("Lanjutkan Crawling Artikel", {
          entity_type: "NewsArticle",
          detail: `${data.created || 0} artikel baru disimpan`,
        });
      }
      await runSearch(savedIds, { analyzeSavedOnly: true, skipToneAnalysis: false });
    } catch (error) {
      if (!isResume && !isRetry && !apifyStateReceived && apifyRequestRef.current) {
        const reason =
          "Request sebelumnya terhenti sebelum Run ID diterima. Actor mungkin sudah dibuat dan statusnya tidak dapat dipastikan.";
        const unconfirmedResult = createUnconfirmedApifyResult(
          apifyRequestRef.current.keywords,
          reason,
        );
        apifyResumePersistenceAvailable = saveApifyResumeState(
          apifyRequestRef.current,
          unconfirmedResult,
        );
        setApifyResumeBlocked(true);
        setDiscoveryResult({
          ...unconfirmedResult,
          ...(!apifyResumePersistenceAvailable ? { apifyResumePersistenceUnavailable: true } : {}),
        });
        setApifyStatus({ active: false, msg: "Status pencarian belum terkonfirmasi." });
      }
      setDiscoveryError(error.message || "Pencarian berita gagal.");
      if (mode === "apify") {
        setApifyStatus({ active: false, msg: "Gagal sinkron: " + (error?.message || "error") });
      }
    } finally {
      pipelineLock.current = false;
      setDiscoveryLoading(false);
      setApifyStatus((status) => (status?.active ? { ...status, active: false } : status));
    }
  };

  const runDiscoverySearch = () => runDiscovery("both");
  const syncFromApify = () => runDiscovery("apify");
  const retryCrawling = (candidates) => runDiscovery("retry_crawl", candidates);

  /**
   * Mengembalikan artikel unik yang lolos filter tanggal, media, keyword,
   * dan duplikasi — cakupan yang sama dengan antrean klasifikasi historis.
   */
  const getScopedArticles = useCallback((articles) => {
    const start = awal ? new Date(`${awal}T00:00:00`).getTime() : Number.NEGATIVE_INFINITY;
    const end = akhir ? new Date(`${akhir}T23:59:59`).getTime() : Number.POSITIVE_INFINITY;
    const kwLower = keywords.map((keyword) => keyword.toLowerCase());
    const scoped = (articles || []).filter((article) => {
      const articleDate = new Date(article.tanggal).getTime();
      if (articleDate < start || articleDate > end) return false;
      if (mediaIds.length && !mediaIds.includes(article.media_source_id)) return false;
      if (kwLower.length) {
        const searchable = [
          article.judul || "",
          article.isi || "",
          ...(Array.isArray(article.kata_kunci) ? article.kata_kunci : []),
        ]
          .join(" ")
          .toLowerCase();
        if (!kwLower.some((keyword) => searchable.includes(keyword))) return false;
      }
      return true;
    });

    const seenUrls = new Set();
    return scoped.filter((article) => {
      if (article.is_duplicate) return false;
      const key = normalizeArticleUrl(article.url) || String(article.id);
      if (seenUrls.has(key)) return false;
      seenUrls.add(key);
      return true;
    });
  }, [awal, akhir, keywords, mediaIds]);

  const classifyNextHistoricalBatch = useCallback(async () => {
    if (
      toneAnalysisLock.current ||
      pipelineLock.current ||
      toneAnalysisLoadingRef.current ||
      discoveryLoadingRef.current ||
      progressActiveRef.current
    ) {
      return;
    }
    if (
      !window.confirm(
        "Klasifikasikan maksimal 10 artikel lama yang belum memiliki tone? Tindakan ini hanya membaca database dan menjalankan aturan lokal; tidak mencari berita, crawling, atau memanggil layanan AI.",
      )
    ) {
      return;
    }

    toneAnalysisLock.current = true;
    setToneAnalysisLoading(true);
    try {
      const articles = await base44.entities.NewsArticle.listAll("-tanggal");
      const unique = getScopedArticles(articles);
      const batch = unique
        .filter((article) => articleNeedsToneAnalysis(article))
        .slice(0, 10);

      if (batch.length === 0) {
        setResults(unique);
        const activeUnanalysed = unique.filter(
          (article) => articleNeedsToneAnalysis(article),
        ).length;
        toast.info(
          activeUnanalysed > 0
            ? "Isi dan judul tidak tersedia untuk dianalisis pada artikel yang tersisa."
            : "Tidak ada kandidat otomatis sesuai filter. Artikel yang sudah dicoba tersedia melalui Analisis ulang.",
        );
        return;
      }

      const response = await base44.functions.invoke("analyzeNewsTone", {
        article_ids: batch.map((article) => article.id),
      });
      const data = response?.data || response;
      if (data?.error) throw new Error(data.error);
      if (!Array.isArray(data?.results)) {
        throw new Error("Server tidak mengembalikan hasil klasifikasi.");
      }

      setResults((current) => {
        const source = current.length ? [...current] : [...unique];
        const knownIds = new Set(source.map((article) => article.id));
        for (const result of data.results) {
          const article = batch.find((item) => item.id === result.id);
          if (article && !knownIds.has(article.id)) {
            source.push(article);
            knownIds.add(article.id);
          }
        }
        return mergeToneAnalysisResults(source, data.results);
      });
      const summary = summarizeToneBatch(data.results, batch.map((a) => a.id));
      setResults((current) => mergeToneAnalysisResults(current, summary.results));
      const message = `${summary.classified} terklasifikasi: ${summary.Positive} Positive, ${summary.Negative} Negative, ${summary.Neutral} Neutral; ${summary.needs_review} perlu review; ${summary.unclassified} unclassified; ${summary.no_content} no content; ${summary.failed} failed; ${summary.skipped} skipped`;
      if (summary.failed) toast.error(message); else toast.success(message);
    } catch (error) {
      toast.error(error?.message || "Klasifikasi tone lokal gagal dijalankan.");
    } finally {
      toneAnalysisLock.current = false;
      setToneAnalysisLoading(false);
    }
  }, [getScopedArticles]);

  const uniqueResults = useMemo(() => results.filter((a) => !a.is_duplicate), [results]);
  const toneStats = useMemo(() => {
    const s = { Positive: 0, Neutral: 0, Negative: 0 };
    uniqueResults.forEach((a) => {
      const t = effectiveTone(a);
      if (["Positive", "Neutral", "Negative"].includes(t)) s[t]++;
    });
    return s;
  }, [uniqueResults]);

  const filteredUniqueResults = useMemo(
    () => getScopedArticles(results),
    [results, awal, akhir, keywords, mediaIds],
  );
  const activeUnanalysedCount = filteredUniqueResults.filter(
    (article) => articleNeedsToneAnalysis(article),
  ).length;
  const totalUnanalysedCount = filteredUniqueResults.filter((article) => !hasClassifiedTone(article)).length;
  const outOfScopeUnanalysedCount = uniqueResults.filter((article) => !hasClassifiedTone(article)).length - totalUnanalysedCount;

  return (
    <div className="space-y-6">
      <Toaster />
      <PageHeader
        title="Monitoring Media Online"
        subtitle="Pencarian, klasifikasi tone lokal, dan laporan pemberitaan media online"
      />

      <div className="flex flex-wrap gap-1 border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
              tab === t.key
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "search" && (
        <SearchForm
          keywords={keywords}
          addKeyword={addKeyword}
          removeKeyword={removeKeyword}
          newKw={newKw}
          setNewKw={setNewKw}
          keywordDB={keywordDB}
          templates={templates}
          loadTemplate={loadTemplate}
          saveTemplate={saveTemplate}
          showSaveTpl={showSaveTpl}
          setShowSaveTpl={setShowSaveTpl}
          templateName={templateName}
          setTemplateName={setTemplateName}
          mediaSources={mediaSources}
          mediaIds={mediaIds}
          toggleMedia={toggleMedia}
          clearMedia={() => setMediaIds([])}
          awal={awal}
          setAwal={setAwal}
          akhir={akhir}
          setAkhir={setAkhir}
          preset={preset}
          setPreset={setPreset}
          onSearch={() => runSearch(undefined, { skipToneAnalysis: true })}
          discoveryLoading={discoveryLoading}
          toneAnalysisLoading={toneAnalysisLoading}
          discoveryMode={discoveryMode}
          progress={progress}
          integrationStatus={integrationStatus}
          onSync={syncFromApify}
          syncStatus={apifyStatus}
        />
      )}

      <DiscoveryStatus
        loading={discoveryLoading}
        disabled={discoveryLoading || progress.active}
        mode={discoveryMode}
        error={discoveryError}
        result={discoveryResult}
        onResume={(runs) => runDiscovery("resume", runs)}
        onRetryCrawling={retryCrawling}
      />

      {tab === "results" && (
        <ResultsView results={results} mediaSources={mediaSources} searched={searched} />
      )}

      {tab === "tone" && (
        <ToneView
          results={filteredUniqueResults}
          toneStats={filteredUniqueResults.reduce((counts, a) => { const tone = effectiveTone(a); if (tone in counts) counts[tone]++; return counts; }, { Positive: 0, Negative: 0, Neutral: 0 })}
          awal={awal}
          akhir={akhir}
          unanalysedCount={totalUnanalysedCount}
          outOfScopeUnanalysedCount={outOfScopeUnanalysedCount}
          needsReviewCount={filteredUniqueResults.filter((article) => articleNeedsReview(article)).length}
          analysisLoading={toneAnalysisLoading}
          disabled={discoveryLoading || progress.active}
          onClassifyNext={classifyNextHistoricalBatch}
          onRetry={async (article) => {
            if (article.tone_reviewed || article.tone_final || hasClassifiedTone(article)) return;
            if (!window.confirm("Analisis ulang artikel ini menggunakan isi tersimpan dan aturan lokal?")) return;
            setToneAnalysisLoading(true);
            try {
              const response = await base44.functions.invoke("analyzeNewsTone", { article_ids: [article.id], force: true });
              const data = response?.data || response;
              if (data?.error || !Array.isArray(data?.results)) throw new Error(data?.error || "Server tidak mengembalikan hasil klasifikasi.");
              const summary = summarizeToneBatch(data.results, [article.id]);
              setResults((current) => mergeToneAnalysisResults(current, summary.results));
              toast.info(summary.results[0].reason || "Analisis selesai.");
            } catch (error) { toast.error(error.message || "Analisis ulang gagal."); }
            finally { setToneAnalysisLoading(false); }
          }}
        />
      )}

      {tab === "stats" && <StatsView results={uniqueResults} />}

      {tab === "report" && (
        <ReportView
          results={uniqueResults}
          toneStats={toneStats}
          keywords={keywords}
          mediaSources={mediaSources}
          mediaIds={mediaIds}
          awal={awal}
          akhir={akhir}
        />
      )}
    </div>
  );
}

function DiscoveryStatus({ loading, disabled, mode, error, result, onResume, onRetryCrawling }) {
  if (!loading && !error && !result) return null;

  const statusLabels = {
    saved: "Berhasil disimpan",
    duplicate: "Duplikat dilewati",
    failed: "Gagal ekstraksi",
    access_denied: "Situs menolak akses",
    rate_limited: "Situs membatasi permintaan",
    upstream_error: "Gangguan situs (5xx)",
    timeout: "Timeout",
    too_large: "Respons terlalu besar",
    extraction_failed: "Gagal ekstraksi",
    summary_only: "Hanya ringkasan ditemukan",
    waiting_for_configuration: "Menunggu percobaan ulang ekstraksi",
    save_failed: "Gagal disimpan",
    save_unverified: "Penyimpanan tidak terverifikasi",
    irrelevant: "Tidak relevan",
    not_crawled: "Belum di-crawl (batas pencarian)",
    out_of_range: "Di luar rentang tanggal",
    date_unverified: "Tanggal publikasi belum terverifikasi",
  };
  const runStatusLabels = {
    FAILED: "gagal",
    ABORTED: "dibatalkan",
    "TIMED-OUT": "timeout",
    RUNNING: "masih berjalan",
    SUCCEEDED: "berhasil",
    NOT_STARTED: "tertunda; belum dijalankan",
    START_ERROR: "gagal memulai; tidak dicoba ulang otomatis",
    DATASET_ERROR: "gagal mengambil dataset",
    POLL_ERROR: "belum terkonfirmasi; gagal memeriksa status",
    STATUS_UNKNOWN: "belum terkonfirmasi",
    READY: "belum berjalan",
    ABORTING: "sedang dihentikan",
    "TIMING-OUT": "sedang timeout",
  };
  const datasetStatusLabels = {
    fetched: "dataset berhasil diambil",
    failed: "dataset gagal diambil",
    pending: "dataset menunggu actor selesai",
    not_fetched: "dataset belum diambil",
  };
  const apifyRuns = apifyRunsFromResult(result);
  const resumeRunPayload = resumableApifyRuns(result);
  const pendingKeywordCount = apifyRuns.filter(
    (run) => !run.runId && run.status === "NOT_STARTED",
  ).length;
  const unconfirmedRunCount = apifyRuns.filter(
    (run) => run.status === "STATUS_UNKNOWN" || run.status === "POLL_ERROR",
  ).length;
  const pollFailureCount = apifyRuns.filter((run) => run.status === "POLL_ERROR").length;
  const unknownActorCount = apifyRuns.filter((run) => run.status === "STATUS_UNKNOWN").length;
  const checkableUnconfirmedRunCount = apifyRuns.filter(
    (run) => run.runId && ["STATUS_UNKNOWN", "POLL_ERROR"].includes(run.status),
  ).length;
  const unconfirmedWithoutRunIdCount = apifyRuns.filter(
    (run) => !run.runId && run.status === "STATUS_UNKNOWN",
  ).length;
  const failedRunCount = apifyRuns.filter((run) =>
    ["FAILED", "ABORTED", "TIMED-OUT", "START_ERROR"].includes(run.status),
  ).length;
  const activeActorCount = apifyRuns.filter(
    (run) => run.runId && ["RUNNING", "READY", "ABORTING", "TIMING-OUT"].includes(run.status),
  ).length;
  const datasetPendingCount = apifyRuns.filter(
    (run) => run.runId && run.status === "SUCCEEDED" && run.datasetStatus !== "fetched",
  ).length;
  const datasetFetchedCount = apifyRuns.filter((run) => run.datasetStatus === "fetched").length;
  const completedKeywordCount = apifyRuns.filter(
    (run) => run.status === "SUCCEEDED" && run.datasetStatus === "fetched",
  ).length;
  const failedStartCount = apifyRuns.filter((run) => run.status === "START_ERROR").length;
  const failedActorCount = apifyRuns.filter((run) =>
    ["FAILED", "ABORTED", "TIMED-OUT"].includes(run.status),
  ).length;
  const failedDatasetCount = apifyRuns.filter((run) => run.datasetStatus === "failed").length;
  const safePendingKeywordCount = unconfirmedWithoutRunIdCount > 0 ? 0 : pendingKeywordCount;
  const blockedPendingKeywordCount = pendingKeywordCount - safePendingKeywordCount;
  const actorCheckCount = activeActorCount + checkableUnconfirmedRunCount;
  const canResumeSafely =
    actorCheckCount > 0 || datasetPendingCount > 0 || safePendingKeywordCount > 0;
  const retryCandidates = retryableCrawlCandidates(result?.articles || []);
  const crawlFailureStatuses = [
    "failed",
    "access_denied",
    "rate_limited",
    "upstream_error",
    "timeout",
    "too_large",
    "extraction_failed",
  ];

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        {loading && (
          <div role="status" className="flex items-center gap-2 text-sm text-primary">
            <Loader2 className="h-4 w-4 animate-spin" />
            {mode === "retry_crawl"
              ? "Mengulang crawling kandidat yang sudah ditemukan tanpa pencarian ulang..."
              : mode !== "both"
                ? "Mengambil kandidat dari Apify, memvalidasi, lalu mencrawl isi artikel..."
                : "Menemukan berita dari GDELT dan Apify, memvalidasi, lalu mencrawl isi artikel..."}
          </div>
        )}
        {error && (
          <div role="alert" className="flex items-start gap-2 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {result && (
          <>
            {result.status === "running" && (
              <div role="status" className="text-sm text-amber-700">
                Proses belum selesai. Actor yang masih berjalan belum memberikan hasil dataset.
              </div>
            )}
            {result.status === "partial" && (
              <div role="status" className="text-sm text-amber-700">
                Hasil belum lengkap; periksa status tiap provider dan keyword. Lanjutkan pekerjaan
                tertunda melalui tombol resume.
              </div>
            )}
            {result.status === "unknown" && (
              <div role="status" className="text-sm text-amber-700">
                Status provider tidak dapat diverifikasi. Hasil belum dapat dianggap lengkap.
              </div>
            )}
            {result.retryOnly && (
              <div role="status" className="text-sm text-muted-foreground">
                Hanya mencoba ulang crawling kandidat yang sudah ditemukan; Google News Scraper
                tidak dijalankan.
              </div>
            )}
            {result.retryableRestored && (
              <div role="status" className="text-sm text-muted-foreground">
                Kandidat crawling gagal dipulihkan dari sesi tab ini. Melanjutkan hanya akan
                mengulang crawling, bukan pencarian berita.
              </div>
            )}
            {result.resumeRestored && (
              <div role="status" className="text-sm text-muted-foreground">
                Status pencarian Apify dipulihkan dari sesi browser. Keyword yang sudah selesai
                tidak akan dijalankan ulang.
              </div>
            )}
            {result.apifyResumeUnavailable && (
              <div role="alert" className="text-sm text-amber-700">
                Status Run ID tidak tersedia atau request terhenti sebelum Run ID diterima. Actor
                mungkin sudah dibuat; sistem tidak akan membuat Actor baru otomatis. Periksa riwayat
                Apify secara manual sebelum memulai pencarian baru.
              </div>
            )}
            {result.apifyResumePersistenceUnavailable && (
              <div role="alert" className="text-sm text-amber-700">
                Browser tidak dapat menyimpan status resume. Jangan muat ulang atau tutup tab;
                lanjutkan hanya selama status masih tersedia di halaman ini.
              </div>
            )}
            {result.retryPersistenceUnavailable && (
              <div role="alert" className="text-sm text-amber-700">
                Browser tidak dapat menyimpan kandidat untuk pemulihan setelah reload. Kandidat
                masih dapat dicoba ulang selama halaman ini terbuka.
              </div>
            )}
            {result.waitingForConfiguration > 0 && (
              <div role="status" className="text-sm text-amber-700">
                Kandidat menunggu percobaan ulang ekstraksi. Retry menggunakan direct HTTP dan tidak
                mengaktifkan layanan proxy.
              </div>
            )}
            {pendingKeywordCount > 0 && (
              <div role="status" className="text-sm text-amber-700">
                {pendingKeywordCount} keyword tertunda dan belum dijalankan. Lanjutkan untuk
                memproses keyword tersebut tanpa mengulang keyword yang sudah selesai.
              </div>
            )}
            {unconfirmedRunCount > 0 && (
              <div role="alert" className="text-sm text-amber-700">
                {unconfirmedRunCount} status Actor belum terkonfirmasi. Run ID yang tersedia hanya
                akan diperiksa; status tidak diketahui tidak dianggap selesai.
              </div>
            )}
            {unconfirmedWithoutRunIdCount > 0 && (
              <div role="alert" className="text-sm text-amber-700">
                {unconfirmedWithoutRunIdCount} keyword belum memiliki Run ID yang dapat diperiksa.
                Keyword tertunda lainnya tidak akan dimulai sampai status ini diperiksa secara
                manual.
              </div>
            )}
            {failedRunCount > 0 && (
              <div role="alert" className="text-sm text-destructive">
                {failedRunCount} keyword gagal atau dihentikan. Kegagalan tidak dianggap selesai dan
                tidak akan dicoba ulang otomatis.
              </div>
            )}
            <div className="flex flex-wrap gap-2 text-sm">
              <Badge variant="outline">Ditemukan: {result.found || 0}</Badge>
              <Badge variant="outline">Berhasil diekstrak: {result.crawled || 0}</Badge>
              <Badge variant="outline">Berhasil disimpan: {result.created || 0}</Badge>
              <Badge variant="outline">Duplikat: {result.skipped || 0}</Badge>
              <Badge variant="outline">Gagal ekstraksi: {result.failed || 0}</Badge>
              {result.summaryOnly > 0 && (
                <Badge variant="outline">Hanya ringkasan: {result.summaryOnly}</Badge>
              )}
              {result.waitingForConfiguration > 0 && (
                <Badge variant="outline">
                  Menunggu konfigurasi: {result.waitingForConfiguration}
                </Badge>
              )}
              {result.irrelevant > 0 && (
                <Badge variant="outline">Tidak relevan: {result.irrelevant}</Badge>
              )}
              {result.outOfRange > 0 && (
                <Badge variant="outline">Di luar tanggal: {result.outOfRange}</Badge>
              )}
              {result.dateUnverified > 0 && (
                <Badge variant="outline">
                  Tanggal belum terverifikasi: {result.dateUnverified}
                </Badge>
              )}
            </div>
            {apifyRuns.length > 0 && (
              <div
                aria-label="Ringkasan status keyword Apify"
                className="flex flex-wrap gap-2 text-sm"
              >
                <Badge variant="outline">Actor aktif: {activeActorCount}</Badge>
                <Badge variant="outline">Gagal memeriksa status: {pollFailureCount}</Badge>
                <Badge variant="outline">Status Actor tidak diketahui: {unknownActorCount}</Badge>
                <Badge variant="outline">Keyword tertunda: {pendingKeywordCount}</Badge>
                <Badge variant="outline">Dataset perlu diambil: {datasetPendingCount}</Badge>
                <Badge variant="outline">Dataset berhasil diambil: {datasetFetchedCount}</Badge>
                <Badge variant="outline">Keyword selesai: {completedKeywordCount}</Badge>
                <Badge variant="outline">Gagal memulai Actor: {failedStartCount}</Badge>
                <Badge variant="outline">Actor gagal: {failedActorCount}</Badge>
                <Badge variant="outline">Gagal mengambil dataset: {failedDatasetCount}</Badge>
              </div>
            )}
            {Array.isArray(result.providers) && (
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {result.providers.map((provider) => (
                  <div key={provider.name}>
                    <span>
                      {provider.name}:{" "}
                      {provider.status === "completed"
                        ? `${provider.found} artikel`
                        : provider.status === "partial"
                          ? `${provider.found} artikel Â· hasil parsial`
                          : provider.status === "running"
                            ? `${provider.found} artikel sementara Â· belum selesai`
                            : provider.error || "Gagal"}
                    </span>
                    {provider.keywords?.map((run) => (
                      <span key={`${provider.name}-${run.keyword}`} className="ml-2">
                        {run.keyword}: {runStatusLabels[run.status] || run.status}
                        {run.runId ? ` [run ${run.runId}]` : ""}
                        {run.datasetStatus
                          ? ` Â· ${datasetStatusLabels[run.datasetStatus] || run.datasetStatus}`
                          : ""}
                        {run.error ? ` (${run.error})` : ""}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            )}
            {resumeRunPayload.length > 0 && canResumeSafely && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onResume(apifyRuns)}
                disabled={disabled}
              >
                <RefreshCw className="mr-2 h-3.5 w-3.5" />
                Lanjutkan: periksa {actorCheckCount} Actor Â· ambil {datasetPendingCount} dataset Â·
                mulai {safePendingKeywordCount} keyword
                {blockedPendingKeywordCount > 0
                  ? ` Â· ${blockedPendingKeywordCount} keyword tertahan`
                  : ""}
              </Button>
            )}
            {retryCandidates.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onRetryCrawling(retryCandidates)}
                disabled={disabled}
              >
                Coba ulang ekstraksi ({retryCandidates.length})
              </Button>
            )}
            {result.sourceCandidates?.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Kandidat sumber yang belum terdaftar (tidak ditambahkan otomatis):{" "}
                {result.sourceCandidates
                  .map((source) => `${source.suggestedName} (${source.host})`)
                  .join(", ")}
              </p>
            )}
            {result.articles?.length > 0 && (
              <ul className="max-h-56 space-y-2 overflow-y-auto border-t border-border pt-3">
                {result.articles.map((article, index) => (
                  <li
                    key={`${article.url}-${index}`}
                    className="flex flex-wrap items-start justify-between gap-2 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <a
                        href={article.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="break-words font-medium text-primary hover:underline"
                      >
                        {article.title || article.url}
                      </a>
                      <p className="text-xs text-muted-foreground">
                        {article.mediaName || "Media tidak teridentifikasi"}
                        {article.provider ? ` Â· ${article.provider}` : ""}
                        {article.reason ? ` Â· ${article.reason}` : ""}
                      </p>
                      {(article.publishedAt || article.discoveredAt || article.crawledAt) && (
                        <p className="text-xs text-muted-foreground">
                          {article.publishedAt &&
                            `Publikasi: ${new Date(article.publishedAt).toLocaleString("id-ID")}`}
                          {article.discoveredAt &&
                            ` Â· Ditemukan: ${new Date(article.discoveredAt).toLocaleString("id-ID")}`}
                          {article.crawledAt &&
                            ` Â· Crawl: ${new Date(article.crawledAt).toLocaleString("id-ID")}`}
                        </p>
                      )}
                    </div>
                    <Badge
                      variant={
                        [...crawlFailureStatuses, "save_failed", "save_unverified"].includes(
                          article.status,
                        )
                          ? "destructive"
                          : article.status === "waiting_for_configuration"
                            ? "secondary"
                            : "outline"
}
                    >
                      {statusLabels[article.status] || article.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

/* ============ SEARCH FORM ============ */
function SearchForm(props) {
  const {
    keywords,
    addKeyword,
    removeKeyword,
    newKw,
    setNewKw,
    keywordDB,
    templates,
    loadTemplate,
    saveTemplate,
    showSaveTpl,
    setShowSaveTpl,
    templateName,
    setTemplateName,
    mediaSources,
    mediaIds,
    toggleMedia,
    clearMedia,
    awal,
    setAwal,
    akhir,
    setAkhir,
    preset,
    setPreset,
    onSearch,
    progress,
    integrationStatus,
    discoveryLoading,
    toneAnalysisLoading,
    discoveryMode,
    onSync,
    syncStatus,
  } = props;
  const integrationStatusClass = integrationStatus.startsWith("Gagal")
    ? "bg-destructive/10 border-destructive/30 text-destructive"
    : integrationStatus.startsWith("Terhubung")
      ? "bg-success/10 border-success/30 text-success"
      : "bg-muted border-border text-muted-foreground";

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-5 space-y-5">
          <div>
            <div className="flex items-center justify-between mb-2">
              <Label className="text-sm font-medium">Kata Kunci Pencarian</Label>
              <div className="flex items-center gap-2">
                {templates.length > 0 && (
                  <Select onValueChange={loadTemplate}>
                    <SelectTrigger className="h-8 w-44 text-xs">
                      <SelectValue placeholder="Muat template" />
                    </SelectTrigger>
                    <SelectContent>
                      {templates.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.nama_template}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 h-8"
                  onClick={() => setShowSaveTpl(true)}
                  disabled={!keywords.length}
                >
                  <Save className="h-3.5 w-3.5" /> Simpan Template
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 min-h-[44px] rounded-lg border border-input p-2.5">
              {keywords.map((k) => (
                <Badge key={k} variant="secondary" className="gap-1 pl-2.5 pr-1 py-1">
                  {k}
                  <button
                    onClick={() => removeKeyword(k)}
                    className="rounded-full hover:bg-muted p-0.5"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
              {keywords.length === 0 && (
                <span className="text-sm text-muted-foreground px-1">
                  Belum ada kata kunci. Tambahkan di bawah.
                </span>
              )}
            </div>
            <div className="mt-2 flex gap-2">
              <Input
                placeholder="Ketik kata kunci lalu Enter (mis. RS Adam Malik)"
                value={newKw}
                onChange={(e) => setNewKw(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addKeyword(newKw);
                  }
                }}
              />
              <Button variant="outline" onClick={() => addKeyword(newKw)} className="gap-1.5">
                <Plus className="h-4 w-4" /> Tambah
              </Button>
            </div>
            {keywordDB.length > 0 && (
              <div className="mt-2.5">
                <p className="text-[11px] text-muted-foreground mb-1.5">
                  Saran kata kunci tersimpan:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {keywordDB
                    .filter((k) => k.status === "Active" && !keywords.includes(k.keyword))
                    .slice(0, 12)
                    .map((k) => (
                      <button
                        key={k.id}
                        onClick={() => addKeyword(k.keyword)}
                        className="rounded-md border border-border bg-muted/40 px-2 py-1 text-xs hover:bg-muted"
                      >
                        + {k.keyword}
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-1">
              <Label className="text-sm font-medium mb-1.5 block">Media Online</Label>
              <div className="max-h-44 overflow-y-auto scrollbar-thin rounded-lg border border-input p-2.5 space-y-1.5">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mediaIds.length === 0}
                    onChange={clearMedia}
                    className="accent-primary"
                  />
                  <span>Semua Media</span>
                </label>
                {mediaSources.map((m) => (
                  <label key={m.id} className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mediaIds.includes(m.id)}
                      onChange={() => toggleMedia(m.id)}
                      className="accent-primary"
                    />
                    <span className="truncate">{m.nama_media}</span>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <Label className="text-sm font-medium mb-1.5 block">Periode</Label>
              <Select
                value={preset}
                onValueChange={(v) => {
                  setPreset(v);
                  if (v !== "custom") {
                    const range = getSearchDateRange(v);
                    setAwal(range.awal);
                    setAkhir(range.akhir);
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[
                    ["30_hari", "30 Hari Terakhir"],
                    ["hari_ini", "Hari Ini"],
                    ["minggu_ini", "7 Hari Terakhir"],
                    ["bulan_ini", "Bulan Ini"],
                    ["tahun_ini", "Tahun Ini"],
                    ["90_hari", "90 Hari Terakhir"],
                    ["custom", "Custom"],
                  ].map(([v, l]) => (
                    <SelectItem key={v} value={v}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <div>
                <Label className="text-xs text-muted-foreground">Tanggal Awal</Label>
                <Input
                  type="date"
                  value={awal}
                  disabled={preset !== "custom"}
                  max={akhir || undefined}
                  onChange={(e) => {
                    setAwal(e.target.value);
                    setPreset("custom");
                  }}
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Tanggal Akhir</Label>
                <Input
                  type="date"
                  value={akhir}
                  disabled={preset !== "custom"}
                  min={awal || undefined}
                  onChange={(e) => {
                    setAkhir(e.target.value);
                    setPreset("custom");
                  }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
            <div className="flex flex-col gap-1 text-xs">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${integrationStatusClass}`}
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Integrasi scraping: {integrationStatus}
                </span>
                <span className="text-muted-foreground">
                  Sinkronkan berita terbaru dari Google News via Apify.
                </span>
              </div>
              {syncStatus && (
                <span
                  className={`px-2.5 py-1 rounded-md ${syncStatus.active ? "text-primary" : "text-muted-foreground"}`}
                >
                  {syncStatus.active ? (
                    <Loader2 className="h-3 w-3 inline mr-1 animate-spin" />
                  ) : null}
                  {syncStatus.msg}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                onClick={onSync}
                disabled={
                  keywords.length === 0 ||
                  progress.active ||
                  discoveryLoading ||
                  toneAnalysisLoading ||
                  syncStatus?.active
                }
                className="gap-2"
              >
                {syncStatus?.active || toneAnalysisLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Sinkronkan dari Apify
              </Button>
              <Button
                onClick={onSearch}
                disabled={
                  keywords.length === 0 ||
                  progress.active ||
                  discoveryLoading ||
                  toneAnalysisLoading
                }
                className="gap-2"
              >
                {progress.active || discoveryLoading || toneAnalysisLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                {toneAnalysisLoading
                  ? "Mengklasifikasikan tone lokal..."
                  : discoveryLoading
                    ? discoveryMode === "apify"
                      ? "Sinkronisasi & crawling..."
                      : "Mencari & mengambil isi..."
                    : "Cari & Monitor"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {progress.active && (
        <Card>
          <CardContent className="p-5">
            <div className="space-y-2.5">
              {STEPS.map((s, i) => (
                <div key={i} className="flex items-center gap-3 text-sm">
                  {i < progress.step ? (
                    <CheckCircle2 className="h-4 w-4 text-success" />
                  ) : i === progress.step ? (
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  ) : (
                    <div className="h-4 w-4 rounded-full border-2 border-muted" />
                  )}
                  <span
                    className={i <= progress.step ? "text-foreground" : "text-muted-foreground"}
                  >
                    {s}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={showSaveTpl} onOpenChange={setShowSaveTpl}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Simpan sebagai Template Keyword</DialogTitle>
            <DialogDescription>
              Beri nama template. Kata kunci terpilih akan disimpan.
            </DialogDescription>
          </DialogHeader>
          <Input
            placeholder="Nama template"
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value)}
          />
          <div className="flex flex-wrap gap-1.5">
            {keywords.map((k) => (
              <Badge key={k} variant="secondary">
                {k}
              </Badge>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSaveTpl(false)}>
              Batal
            </Button>
            <Button onClick={saveTemplate} disabled={!templateName.trim()}>
              Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function setMediaIdsFn(props) {
  // helper untuk "Semua Media" — clear selection
  if (props.mediaIds && window.__clearMedia) window.__clearMedia();
}

/* ============ RESULTS VIEW ============ */
function ResultsView({ results, mediaSources, searched = false }) {
  const [search, setSearch] = useState("");
  const [fMedia, setFMedia] = useState("all");
  const [fTone, setFTone] = useState("all");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState(null);
  const [correct, setCorrect] = useState(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const pageSize = 10;

  const mediaName = (id) =>
    mediaSources.find((m) => m.id === id)?.nama_media ||
    results.find((a) => a.media_source_id === id)?.media_name ||
    "-";

  const filtered = useMemo(() => {
    let r = results.filter((a) => !a.is_duplicate);
    if (search) r = r.filter((a) => (a.judul || "").toLowerCase().includes(search.toLowerCase()));
    if (fMedia !== "all") r = r.filter((a) => a.media_source_id === fMedia);
    if (fTone !== "all") r = r.filter((a) => effectiveTone(a) === fTone);
    r = [...r].sort((a, b) => {
      if (sort === "newest") return new Date(b.tanggal) - new Date(a.tanggal);
      if (sort === "oldest") return new Date(a.tanggal) - new Date(b.tanggal);
      if (sort === "media") return (a.media_name || "").localeCompare(b.media_name || "");
      if (sort === "tone") return (effectiveTone(a) || "").localeCompare(effectiveTone(b) || "");
      if (sort === "confidence") return (b.confidence_score || 0) - (a.confidence_score || 0);
      return 0;
    });
    return r;
  }, [results, search, fMedia, fTone, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageItems = filtered.slice((page - 1) * pageSize, page * pageSize);

  const stats = useMemo(() => {
    const s = { Positive: 0, Neutral: 0, Negative: 0 };
    filtered.forEach((a) => {
      const t = effectiveTone(a);
      if (["Positive", "Neutral", "Negative"].includes(t)) s[t] = (s[t] || 0) + 1;
    });
    return s;
  }, [filtered]);

  const crawlContent = async (a) => {
    const res = await base44.functions.invoke("crawlArticleContentFromApify", { article_id: a.id });
    const data = res?.data || res;
    if (data?.error) throw new Error(data.error);
    if (!data?.updated) {
      toast.info(data?.message || "Isi artikel tidak diperbarui.");
      return;
    }
    await logAudit("Ambil Isi Artikel", {
      entity_type: "NewsArticle",
      entity_id: a.id,
      detail: `${data.chars || 0} karakter via Apify`,
    });
    window.location.reload();
  };

  const saveCorrection = async (tone) => {
    try {
      const me = await base44.auth.me();
      await base44.entities.NewsArticle.update(correct.id, {
        tone_final: tone,
        tone_reviewed: true,
        tone_reviewed_by: me?.full_name || me?.email || "User",
        tone_reviewed_at: new Date().toISOString(),
      });
      await logAudit("Koreksi Tone Berita", {
        entity_type: "NewsArticle",
        entity_id: correct.id,
        detail: `${correct.tone || "N/A"} → ${tone}`,
      });
      // update local
      const upd = (arr) =>
        arr.map((a) =>
          a.id === correct.id
            ? {
                ...a,
                tone_final: tone,
                tone_reviewed: true,
                tone_reviewed_by: me?.full_name || me?.email || "User",
                tone_reviewed_at: new Date().toISOString(),
              }
            : a,
        );
      // results is parent state; we can't set it here easily — reload
      setCorrect(null);
      window.location.reload();
    } catch (e) {
      console.error(e);
    }
  };

  if (results.length === 0) {
    return (
      <EmptyState
        icon={Newspaper}
        title={
          searched
            ? "Belum ada berita yang tersimpan untuk kriteria pencarian ini."
            : "Belum ada hasil pencarian."
        }
        description={
          searched
            ? "Silakan gunakan Sinkronkan dari Apify jika ingin mengumpulkan berita baru."
            : "Jalankan pencarian dari tab Pencarian Berita untuk melihat hasil monitoring."
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Newspaper} label="Total Berita" value={formatAngkaID(filtered.length)} />
        <StatCard
          icon={ThumbsUp}
          label="Positif"
          value={formatAngkaID(stats.Positive)}
          tone="positive"
        />
        <StatCard icon={Minus} label="Netral" value={formatAngkaID(stats.Neutral)} tone="neutral" />
        <StatCard
          icon={ThumbsDown}
          label="Negatif"
          value={formatAngkaID(stats.Negative)}
          tone="negative"
        />
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Cari judul berita…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9"
              />
            </div>
            <Select
              value={fMedia}
              onValueChange={(v) => {
                setFMedia(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Media" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Media</SelectItem>
                {mediaSources.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.nama_media}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={fTone}
              onValueChange={(v) => {
                setFTone(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-36">
                <SelectValue placeholder="Tone" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Tone</SelectItem>
                <SelectItem value="Positive">Positif</SelectItem>
                <SelectItem value="Neutral">Netral</SelectItem>
                <SelectItem value="Negative">Negatif</SelectItem>
              </SelectContent>
            </Select>
            <Select value={sort} onValueChange={setSort}>
              <SelectTrigger className="w-40">
                <ArrowDownUp className="h-3.5 w-3.5 mr-1" />
                <SelectValue placeholder="Urutkan" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Terbaru</SelectItem>
                <SelectItem value="oldest">Terlama</SelectItem>
                <SelectItem value="media">Media</SelectItem>
                <SelectItem value="tone">Tone</SelectItem>
                <SelectItem value="confidence">Confidence</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 border-b border-border">
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="px-3 py-3 font-medium">No</th>
                  <th className="px-3 py-3 font-medium">Tanggal</th>
                  <th className="px-3 py-3 font-medium">Judul Berita</th>
                  <th className="px-3 py-3 font-medium">Media</th>
                  <th className="px-3 py-3 font-medium">Tone</th>
                  <th className="px-3 py-3 font-medium">Confidence</th>
                  <th className="px-3 py-3 font-medium">Link</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((a, i) => {
                  const tone = effectiveTone(a);
                  const cl = confidenceLevel(a.confidence_score);
                  const needsReview = articleNeedsReview(a);
                  const analysisReason = formatAnalysisReason(a);
                  return (
                    <tr
                      key={a.id}
                      className="border-b border-border hover:bg-muted/30 cursor-pointer"
                      onClick={() => setDetail(a)}
                    >
                      <td className="px-3 py-3 text-muted-foreground">
                        {(page - 1) * pageSize + i + 1}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-muted-foreground">
                        {formatTanggalShortID(a.tanggal)}
                      </td>
                      <td className="px-3 py-3 max-w-[320px]">
                        <p className="font-medium line-clamp-2">{a.judul}</p>
                        {(a.kata_kunci || []).slice(0, 2).map((k, j) => (
                          <span key={j} className="mr-1 text-[10px] text-muted-foreground">
                            #{k}
                          </span>
                        ))}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {a.media_name || mediaName(a.media_source_id)}
                      </td>
                      <td className="px-3 py-3">
                        <ToneBadge tone={tone} reviewed={a.tone_reviewed} />
                        {!tone && <div className="text-xs text-warning">{toneStatusLabel(a)}</div>}
                        {needsReview && (
                          <div className="text-[11px] text-warning">Perlu Review</div>
                        )}
                        {analysisReason &&
                          (needsReview || !tone || a.ai_raw_result?.limited_info) && (
                            <div className="max-w-[200px] text-[10px] text-muted-foreground">
                              {analysisReason}
                            </div>
                          )}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${cl.cls}`}
                        >
                          {a.confidence_score ?? "N/A"} Â· {cl.label}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        {a.url ? (
                          <a
                            href={a.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="text-primary hover:underline"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {pageItems.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-10 text-center text-muted-foreground">
                      Tidak ada berita sesuai filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {filtered.length > pageSize && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-border">
              <span className="text-xs text-muted-foreground">
                Menampilkan {(page - 1) * pageSize + 1}“{Math.min(page * pageSize, filtered.length)}{" "}
                dari {filtered.length}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-sm">
                  Hal {page} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <NewsDetailDialog
        article={detail}
        open={!!detail}
        onOpenChange={(o) => !o && setDetail(null)}
        onCorrectTone={(a) => {
          setDetail(null);
          setCorrect(a);
        }}
        onCrawlContent={crawlContent}
        mediaName={detail ? mediaName(detail.media_source_id) : ""}
      />

      <Dialog open={!!correct} onOpenChange={(o) => !o && setCorrect(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Koreksi Tone Berita</DialogTitle>
            <DialogDescription>{correct?.judul}</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Tone AI:</span>
            <ToneBadge tone={correct?.tone} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {["Positive", "Neutral", "Negative"].map((t) => (
              <Button
                key={t}
                variant="outline"
                onClick={() => saveCorrection(t)}
                className="flex-col h-auto py-3 gap-1"
              >
                <ToneBadge tone={t} size="md" />
                <span className="text-xs">{toneLabel(t)}</span>
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}


/* ============ STATS VIEW ============ */
function StatsView({ results }) {
  const perMedia = useMemo(() => {
    const map = {};
    results.forEach((a) => {
      const n = a.media_name || "Unknown";
      map[n] = map[n] || { total: 0, Positive: 0, Neutral: 0, Negative: 0 };
      map[n].total++;
      const t = effectiveTone(a);
      if (["Positive", "Neutral", "Negative"].includes(t)) map[n][t]++;
    });
    return Object.entries(map)
      .map(([name, v]) => ({
        name,
        ...v,
        pctPos: v.total ? (v.Positive / v.total) * 100 : 0,
        pctNeu: v.total ? (v.Neutral / v.total) * 100 : 0,
        pctNeg: v.total ? (v.Negative / v.total) * 100 : 0,
      }))
      .sort((a, b) => b.total - a.total);
  }, [results]);

  const topKeyword = useMemo(() => {
    const map = {};
    results.forEach((a) => (a.kata_kunci || []).forEach((k) => (map[k] = (map[k] || 0) + 1)));
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, value]) => ({ name, value }));
  }, [results]);

  const topTopics = useMemo(() => {
    const map = {};
    results.forEach((a) => (a.topik || []).forEach((t) => (map[t] = (map[t] || 0) + 1)));
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, value]) => ({ name, value }));
  }, [results]);

  if (results.length === 0)
    return (
      <EmptyState
        icon={Newspaper}
        title="Belum ada statistik."
        description="Jalankan pencarian untuk melihat statistik media."
      />
    );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Keyword Paling Banyak Ditemukan</CardTitle>
          </CardHeader>
          <CardContent>
            {topKeyword.length ? (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={topKeyword} layout="vertical" margin={{ left: 30, right: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    tick={{ fontSize: 10 }}
                    tickLine={false}
                    axisLine={false}
                    width={130}
                  />
                  <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="value" fill="var(--chart-3)" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-sm text-muted-foreground">Belum ada data.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Topik Paling Sering Muncul</CardTitle>
          </CardHeader>
          <CardContent>
            {topTopics.length ? (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={topTopics} layout="vertical" margin={{ left: 30, right: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    tick={{ fontSize: 10 }}
                    tickLine={false}
                    axisLine={false}
                    width={130}
                  />
                  <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="value" fill="var(--primary)" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-sm text-muted-foreground">Belum ada data topik.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Statistik per Media</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 border-b border-border">
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="px-3 py-3 font-medium">Media</th>
                  <th className="px-3 py-3 font-medium text-right">Total</th>
                  <th className="px-3 py-3 font-medium text-right">Positif</th>
                  <th className="px-3 py-3 font-medium text-right">Netral</th>
                  <th className="px-3 py-3 font-medium text-right">Negatif</th>
                  <th className="px-3 py-3 font-medium text-right">% Positif</th>
                  <th className="px-3 py-3 font-medium text-right">% Netral</th>
                  <th className="px-3 py-3 font-medium text-right">% Negatif</th>
                </tr>
              </thead>
              <tbody>
                {perMedia.map((m) => (
                  <tr key={m.name} className="border-b border-border">
                    <td className="px-3 py-3 font-medium">{m.name}</td>
                    <td className="px-3 py-3 text-right">{m.total}</td>
                    <td className="px-3 py-3 text-right text-success">{m.Positive}</td>
                    <td className="px-3 py-3 text-right text-muted-foreground">{m.Neutral}</td>
                    <td className="px-3 py-3 text-right text-destructive">{m.Negative}</td>
                    <td className="px-3 py-3 text-right">{formatPersenID(m.pctPos)}</td>
                    <td className="px-3 py-3 text-right">{formatPersenID(m.pctNeu)}</td>
                    <td className="px-3 py-3 text-right">{formatPersenID(m.pctNeg)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/* ============ REPORT VIEW ============ */
function ReportView({ results, toneStats, keywords, mediaSources, mediaIds, awal, akhir }) {
  const [busy, setBusy] = useState("");

  if (results.length === 0)
    return (
      <EmptyState
        icon={FileText}
        title="Belum ada data untuk dilaporkan."
        description="Jalankan pencarian terlebih dahulu, lalu unduh laporan."
      />
    );

  const periode = `${formatTanggalID(awal)} s.d ${formatTanggalID(akhir)}`;
  const mediaLabel =
    mediaIds.length === 0
      ? "Semua Media"
      : mediaIds
          .map((id) => mediaSources.find((m) => m.id === id)?.nama_media)
          .filter(Boolean)
          .join(", ");
  const exec = `Pada periode ${formatTanggalID(awal)} sampai ${formatTanggalID(akhir)} terdapat ${results.length} pemberitaan terkait ${keywords.join(", ") || "(tanpa keyword)"} dari ${new Set(results.map((r) => r.media_name)).size} media yang dipantau. Sebanyak ${toneStats.Positive} berita memiliki tone positif, ${toneStats.Neutral} netral, dan ${toneStats.Negative} negatif. ${
    results.length
      ? `Media dengan jumlah pemberitaan terbanyak adalah ${
          results.reduce((acc, r) => {
            const n = r.media_name || "?";
            acc[n] = (acc[n] || 0) + 1;
            return acc;
          }, {})
            ? Object.entries(
                results.reduce((acc, r) => {
                  const n = r.media_name || "?";
                  acc[n] = (acc[n] || 0) + 1;
                  return acc;
                }, {}),
              ).sort((a, b) => b[1] - a[1])[0][0]
            : ""
        }.`
      : ""
  }`;

  const detailRows = [
    ["Tanggal", "Judul", "Media", "URL", "Keyword", "Tone", "Confidence", "Analisis Isi"],
    ...results.map((r) => [
      formatTanggalID(r.tanggal),
      r.judul,
      r.media_name,
      r.url,
      (r.kata_kunci || []).join("; "),
      toneLabel(effectiveTone(r)),
      r.confidence_score ?? "",
      (r.analisis_isi || "").slice(0, 200),
    ]),
  ];

  const statRows = [
    ["Metric", "Nilai"],
    ["Periode", periode],
    ["Keyword", keywords.join(", ")],
    ["Total Berita", results.length],
    ["Positif", toneStats.Positive],
    ["Netral", toneStats.Neutral],
    ["Negatif", toneStats.Negative],
  ];

  const doExport = async (fmt) => {
    setBusy(fmt);
    try {
      const base = {
        title: "Laporan Monitoring Media Online",
        periode,
        executiveSummary: exec,
        sections: [
          {
            title: "Ringkasan",
            items: [
              ["Periode", periode],
              ["Keyword", keywords.join(", ")],
              ["Media", mediaLabel],
              ["Total Berita", results.length],
            ],
          },
          {
            title: "Rekap Tone",
            items: [
              ["Positif", toneStats.Positive],
              ["Netral", toneStats.Neutral],
              ["Negatif", toneStats.Negative],
            ],
          },
        ],
        tables: [{ title: "Detail Berita", rows: detailRows }],
        fileName: `laporan_media_online_${awal}_${akhir}`,
      };
      if (fmt === "PDF") await exportPDF(base);
      if (fmt === "DOCX") await exportDOCX(base);
      if (fmt === "XLSX")
        await exportXLSX({
          reportId: "",
          fileName: `laporan_media_online_${awal}_${akhir}`,
          sheets: [
            { name: "Summary", rows: statRows },
            { name: "Detail Berita", rows: detailRows },
          ],
        });
    } catch (e) {
      console.error(e);
    }
    setBusy("");
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Executive Summary</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm leading-relaxed text-foreground/90">{exec}</p>
          <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
            <Mini label="Periode" value={periode} />
            <Mini label="Keyword" value={keywords.join(", ") || "-"} />
            <Mini label="Media" value={mediaLabel} />
            <Mini label="Total Berita" value={results.length} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Unduh Laporan</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">
            Pilih format laporan. File akan diunduh dan dicatat di riwayat export.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => doExport("PDF")} disabled={!!busy} className="gap-2">
              {busy === "PDF" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileText className="h-4 w-4" />
              )}{" "}
              Download PDF
            </Button>
            <Button
              onClick={() => doExport("XLSX")}
              disabled={!!busy}
              variant="outline"
              className="gap-2"
            >
              {busy === "XLSX" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-4 w-4" />
              )}{" "}
              Download XLSX (CSV)
            </Button>
            <Button
              onClick={() => doExport("DOCX")}
              disabled={!!busy}
              variant="outline"
              className="gap-2"
            >
              {busy === "DOCX" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileType className="h-4 w-4" />
              )}{" "}
              Download DOCX
            </Button>
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            Catatan: Format XLSX diekspor sebagai CSV multi-sheet (dibuka di Excel/Google Sheets).
            Format DOCX diekspor sebagai dokumen HTML (.doc) yang kompatibel dengan Word.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function Mini({ label, value }) {
  return (
    <div className="rounded-lg bg-muted/50 p-3">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="text-sm font-medium mt-0.5 truncate">{value}</p>
    </div>
  );
}
