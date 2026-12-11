import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "@/lib/navigation";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Search, Save, X, Plus, Loader2, CheckCircle2, Newspaper,
  ThumbsUp, Minus, ThumbsDown, Filter, ArrowDownUp, ChevronLeft, ChevronRight,
  ExternalLink, Pencil, FileText, FileSpreadsheet, FileType, AlertCircle, RefreshCw
} from "lucide-react";
import PageHeader from "@/components/sikom/PageHeader";
import StatCard from "@/components/sikom/StatCard";
import ToneBadge from "@/components/sikom/ToneBadge";
import EmptyState from "@/components/sikom/EmptyState";
import NewsDetailDialog, { METRICS } from "@/components/sikom/NewsDetailDialog";
import ConfirmDialog from "@/components/sikom/ConfirmDialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription
} from "@/components/ui/dialog";
import {
  ResponsiveContainer, PieChart, Pie, Cell, Legend, Tooltip,
  AreaChart, Area, XAxis, YAxis, CartesianGrid, BarChart, Bar
} from "recharts";
import { logAudit } from "@/lib/audit";
import { exportPDF, exportXLSX, exportDOCX } from "@/lib/exporter";
import {
  formatAngkaID, formatPersenID, formatTanggalID, formatTanggalShortID,
  periodePreset, effectiveTone, toneLabel, confidenceLevel, dayKey
} from "@/lib/sikom";

const TONE_COLORS = { Positive: "var(--success)", Neutral: "var(--muted-foreground)", Negative: "var(--destructive)" };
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
  "Menganalisis tone",
  "Membuat ringkasan",
  "Selesai",
];

const SEARCH_SCOPES = [
  { value: "hospital", label: "RSUP H. Adam Malik" },
  { value: "sumut", label: "Kesehatan Sumatera Utara" },
  { value: "national", label: "Kesehatan Nasional" },
];

export default function NewsMonitoring() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "search";
  const setTab = (t) => setParams({ tab: t }, { replace: true });

  const [keywords, setKeywords] = useState([]);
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
  const [scope, setScope] = useState("hospital");
  const [discoveryLoading, setDiscoveryLoading] = useState(false);
  const [discoveryError, setDiscoveryError] = useState("");
  const [discoveryResult, setDiscoveryResult] = useState(null);

  useEffect(() => {
    const p = periodePreset("30_hari");
    setAwal(p.awal.split("T")[0]); setAkhir(p.akhir.split("T")[0]);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [kw, tpl, ms] = await Promise.all([
          base44.entities.Keyword.list(),
          base44.entities.KeywordTemplate.list(),
          base44.entities.MediaSource.list()
        ]);
        setKeywordDB(kw || []);
        setTemplates(tpl || []);
        setMediaSources((ms || []).filter(m => m.tipe_media === "Media Online"));
        const defaults = (kw || []).filter(k => k.is_default && k.status === "Active").map(k => k.keyword);
        if (defaults.length) setKeywords(defaults.slice(0, 5));
      } catch (e) { console.error(e); }
    })();
  }, []);

  const addKeyword = (val) => {
    const v = (val || "").trim();
    if (!v) return;
    setKeywords(prev => prev.includes(v) ? prev : [...prev, v]);
    setNewKw("");
  };
  const removeKeyword = (k) => setKeywords(prev => prev.filter(x => x !== k));

  const toggleMedia = (id) => setMediaIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  const saveTemplate = async () => {
    if (!templateName.trim() || keywords.length === 0) return;
    try {
      await base44.entities.KeywordTemplate.create({ nama_template: templateName.trim(), keywords });
      await logAudit("Simpan Template Keyword", { entity_type: "KeywordTemplate", detail: templateName.trim() });
      setTemplates(await base44.entities.KeywordTemplate.list());
      setShowSaveTpl(false); setTemplateName("");
    } catch (e) { console.error(e); }
  };
  const loadTemplate = (id) => {
    const t = templates.find(t => t.id === id);
    if (t) setKeywords(t.keywords || []);
  };

  const runSearch = async (extraArticleIds = []) => {
    if (keywords.length === 0) return;
    setProgress({ active: true, step: 0, log: [STEPS[0]] });
    setSearched(true);
    try {
      // Step 1: ambil artikel dari DB (demo data / hasil sync sebelumnya)
      setProgress(p => ({ ...p, step: 1, log: [...p.log, STEPS[1]] }));
      const recent = await base44.entities.NewsArticle.list("-tanggal", 1000);
      const extras = await Promise.all(
        extraArticleIds.map(id => base44.entities.NewsArticle.get(id))
      );
      const all = [...new Map([...(recent || []), ...extras].filter(Boolean).map(article => [article.id, article])).values()];
      const awalISO = awal + "T00:00:00", akhirISO = akhir + "T23:59:59";
      let filtered = (all || []).filter(a => {
        const t = new Date(a.tanggal).getTime();
        if (t < new Date(awalISO).getTime() || t > new Date(akhirISO).getTime()) return false;
        if (mediaIds.length && !mediaIds.includes(a.media_source_id)) return false;
        return true;
      });
      // keyword match
      const kwLower = keywords.map(k => k.toLowerCase());
      filtered = filtered.filter(a => {
        const hay = ((a.judul || "") + " " + (a.isi || "") + " " + (a.kata_kunci || []).join(" ")).toLowerCase();
        return kwLower.some(k => hay.includes(k));
      });

      // Step 2: deduplikasi
      setProgress(p => ({ ...p, step: 2, log: [...p.log, STEPS[2]] }));
      const urlGroups = {};
      filtered.forEach(a => {
        const key = (a.url || "").replace(/[^a-z0-9]/gi, "").toLowerCase() || a.judul.toLowerCase();
        if (!urlGroups[key]) urlGroups[key] = [];
        urlGroups[key].push(a);
      });
      const deduped = [];
      Object.values(urlGroups).forEach(group => {
        group.forEach((a, i) => {
          deduped.push({ ...a, is_duplicate: i > 0, duplicate_group_id: group[0].id });
        });
      });

      // Step 3-5: AI tone analysis untuk artikel tanpa tone
      const needAnalysis = deduped.filter(a => !a.is_duplicate && !a.tone);
      setProgress(p => ({ ...p, step: 3, log: [...p.log, STEPS[3]] }));
      if (needAnalysis.length > 0) {
        const me = await base44.auth.me();
        for (let i = 0; i < needAnalysis.length; i += 10) {
          const batch = needAnalysis.slice(i, i + 10);
          try {
            const res = await base44.functions.invoke("analyzeNewsTone", {
              articles: batch.map(a => ({ id: a.id, judul: a.judul, isi: a.isi, media_name: a.media_name }))
            });
            const data = res?.data || res;
            const resultsArr = data?.results || [];
            for (const r of resultsArr) {
              await base44.entities.NewsArticle.update(r.id, {
                tone: r.tone, confidence_score: r.confidence_score,
                analisis_isi: r.analisis_isi, topik: r.topik,
                ai_raw_result: { tone: r.tone, confidence: r.confidence_score }
              });
              const idx = deduped.findIndex(a => a.id === r.id);
              if (idx >= 0) Object.assign(deduped[idx], { tone: r.tone, confidence_score: r.confidence_score, analisis_isi: r.analisis_isi, topik: r.topik });
            }
          } catch (e) { console.warn("AI analysis gagal batch", e?.message); }
        }
      }
      setProgress(p => ({ ...p, step: 4, log: [...p.log, STEPS[4]] }));
      setProgress(p => ({ ...p, step: 5, log: [...p.log, STEPS[5]] }));

      // Simpan MonitoringReport
      try {
        const me = await base44.auth.me();
        await base44.entities.MonitoringReport.create({
          user_id: me?.id || "", jenis_monitoring: "Media Online",
          tanggal_awal: awal, tanggal_akhir: akhir,
          media_ids: mediaIds, keywords, total_data: deduped.filter(a => !a.is_duplicate).length,
          status: "Completed"
        });
        await logAudit("Pencarian Monitoring Berita", { entity_type: "MonitoringReport", detail: `${keywords.length} keyword, ${deduped.length} artikel` });
      } catch (e) { console.warn(e); }

      setResults(deduped);
      setTimeout(() => setProgress({ active: false, step: -1, log: [] }), 800);
      setTab("results");
    } catch (e) {
      console.error(e);
      setProgress({ active: false, step: -1, log: [] });
    }
  };

  const runDiscoverySearch = async () => {
    if (keywords.length === 0 || discoveryLoading || progress.active) return;
    setDiscoveryLoading(true);
    setDiscoveryError("");
    setDiscoveryResult(null);
    try {
      const response = await base44.functions.invoke("discoverNews", {
        keywords,
        dateFrom: awal,
        dateTo: akhir,
        scope,
        maxArticles: 10,
      });
      const data = response?.data || response;
      setDiscoveryResult(data);
      if (data?.error) throw new Error(data.error);
      const savedIds = (data?.articles || [])
        .filter(article => article.status === "saved" && article.id)
        .map(article => article.id);
      await runSearch(savedIds);
    } catch (error) {
      setDiscoveryError(error.message || "Pencarian berita gagal.");
    } finally {
      setDiscoveryLoading(false);
    }
  };

  const syncFromApify = async () => {
    if (keywords.length === 0) return;
    setApifyStatus({ active: true, msg: "Menjalankan Apify Google News Scraper…" });
    try {
      const res = await base44.functions.invoke("fetchNewsFromApify", {
        keywords, dateFrom: awal, dateTo: akhir, maxPerQuery: 10
      });
      const data = res?.data || res;
      if (data?.error) throw new Error(data.error);
      setIntegrationStatus("Terhubung (Apify)");
      setApifyStatus({ active: false, msg: `Tersinkron: ${data.created || 0} baru, ${data.skipped || 0} duplikat dari ${data.found || 0} ditemukan` });
      await logAudit("Sinkronisasi Apify", { entity_type: "NewsArticle", detail: `${data.created || 0} artikel baru` });
      await runSearch();
    } catch (e) {
      setApifyStatus({ active: false, msg: "Gagal sinkron: " + (e?.message || "error") });
    }
  };

  const uniqueResults = useMemo(() => results.filter(a => !a.is_duplicate), [results]);
  const toneStats = useMemo(() => {
    const s = { Positive: 0, Neutral: 0, Negative: 0 };
    uniqueResults.forEach(a => { const t = effectiveTone(a); if (t) s[t] = (s[t]||0)+1; });
    return s;
  }, [uniqueResults]);

  return (
    <div className="space-y-6">
      <PageHeader title="Monitoring Media Online" subtitle="Pencarian, analisis tone AI, dan laporan pemberitaan media online" />

      <div className="flex flex-wrap gap-1 border-b border-border">
        {TABS.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
              tab === t.key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === "search" && (
        <SearchForm
          keywords={keywords} addKeyword={addKeyword} removeKeyword={removeKeyword} newKw={newKw} setNewKw={setNewKw}
          keywordDB={keywordDB} templates={templates} loadTemplate={loadTemplate} saveTemplate={saveTemplate}
          showSaveTpl={showSaveTpl} setShowSaveTpl={setShowSaveTpl} templateName={templateName} setTemplateName={setTemplateName}
          mediaSources={mediaSources} mediaIds={mediaIds} toggleMedia={toggleMedia} clearMedia={() => setMediaIds([])}
          awal={awal} setAwal={setAwal} akhir={akhir} setAkhir={setAkhir} preset={preset} setPreset={setPreset}
          scope={scope} setScope={setScope}
          onSearch={runDiscoverySearch} discoveryLoading={discoveryLoading}
          progress={progress} integrationStatus={integrationStatus}
          onSync={syncFromApify} syncStatus={apifyStatus}
        />
      )}

      <DiscoveryStatus loading={discoveryLoading} error={discoveryError} result={discoveryResult} />

      {tab === "results" && (
        <ResultsView results={results} mediaSources={mediaSources} />
      )}

      {tab === "tone" && (
        <ToneView results={uniqueResults} toneStats={toneStats} awal={awal} akhir={akhir} />
      )}

      {tab === "stats" && (
        <StatsView results={uniqueResults} />
      )}

      {tab === "report" && (
        <ReportView results={uniqueResults} toneStats={toneStats} keywords={keywords} mediaSources={mediaSources} mediaIds={mediaIds} awal={awal} akhir={akhir} />
      )}
    </div>
  );
}

function DiscoveryStatus({ loading, error, result }) {
  if (!loading && !error && !result) return null;

  const statusLabels = {
    saved: "Berhasil disimpan",
    duplicate: "Duplikat dilewati",
    failed: "Gagal diambil",
    irrelevant: "Tidak relevan",
    not_crawled: "Belum di-crawl (batas pencarian)",
    out_of_range: "Di luar rentang tanggal",
  };

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        {loading && (
          <div role="status" className="flex items-center gap-2 text-sm text-primary">
            <Loader2 className="h-4 w-4 animate-spin" />
            Menemukan berita dari GDELT dan Google News melalui Apify, lalu mengambil isi artikel dengan Apify...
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
            <div className="flex flex-wrap gap-2 text-sm">
              <Badge variant="outline">Ditemukan: {result.found || 0}</Badge>
              <Badge variant="outline">Di-crawl: {result.crawled || 0}</Badge>
              <Badge variant="outline">Disimpan: {result.created || 0}</Badge>
              <Badge variant="outline">Duplikat: {result.skipped || 0}</Badge>
              <Badge variant="outline">Gagal: {result.failed || 0}</Badge>
              {result.irrelevant > 0 && <Badge variant="outline">Tidak relevan: {result.irrelevant}</Badge>}
              {result.outOfRange > 0 && <Badge variant="outline">Di luar tanggal: {result.outOfRange}</Badge>}
              {result.sourcesAdded > 0 && <Badge variant="outline">Sumber baru: {result.sourcesAdded}</Badge>}
            </div>
            {Array.isArray(result.providers) && (
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {result.providers.map(provider => (
                  <span key={provider.name}>
                    {provider.name}: {provider.status === "completed" ? `${provider.found} artikel` : provider.error}
                  </span>
                ))}
              </div>
            )}
            {result.sourceRegistrationErrors?.length > 0 && (
              <p className="text-xs text-muted-foreground">{result.sourceRegistrationErrors.join(" ")}</p>
            )}
            {result.articles?.length > 0 && (
              <ul className="max-h-56 space-y-2 overflow-y-auto border-t border-border pt-3">
                {result.articles.map((article, index) => (
                  <li key={`${article.url}-${index}`} className="flex flex-wrap items-start justify-between gap-2 text-sm">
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
                        {article.provider ? ` · ${article.provider}` : ""}
                        {article.reason ? ` · ${article.reason}` : ""}
                      </p>
                    </div>
                    <Badge variant={article.status === "failed" ? "destructive" : "outline"}>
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
  const { keywords, addKeyword, removeKeyword, newKw, setNewKw, keywordDB, templates, loadTemplate, saveTemplate,
    showSaveTpl, setShowSaveTpl, templateName, setTemplateName, mediaSources, mediaIds, toggleMedia, clearMedia,
    awal, setAwal, akhir, setAkhir, preset, setPreset, onSearch, progress, integrationStatus,
    scope, setScope, discoveryLoading, onSync, syncStatus } = props;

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
                    <SelectTrigger className="h-8 w-44 text-xs"><SelectValue placeholder="Muat template" /></SelectTrigger>
                    <SelectContent>{templates.map(t => <SelectItem key={t.id} value={t.id}>{t.nama_template}</SelectItem>)}</SelectContent>
                  </Select>
                )}
                <Button variant="outline" size="sm" className="gap-1.5 h-8" onClick={() => setShowSaveTpl(true)} disabled={!keywords.length}>
                  <Save className="h-3.5 w-3.5" /> Simpan Template
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 min-h-[44px] rounded-lg border border-input p-2.5">
              {keywords.map(k => (
                <Badge key={k} variant="secondary" className="gap-1 pl-2.5 pr-1 py-1">
                  {k}
                  <button onClick={() => removeKeyword(k)} className="rounded-full hover:bg-muted p-0.5"><X className="h-3 w-3" /></button>
                </Badge>
              ))}
              {keywords.length === 0 && <span className="text-sm text-muted-foreground px-1">Belum ada kata kunci. Tambahkan di bawah.</span>}
            </div>
            <div className="mt-2 flex gap-2">
              <Input placeholder="Ketik kata kunci lalu Enter (mis. RS Adam Malik)" value={newKw}
                onChange={e => setNewKw(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addKeyword(newKw); } }} />
              <Button variant="outline" onClick={() => addKeyword(newKw)} className="gap-1.5"><Plus className="h-4 w-4" /> Tambah</Button>
            </div>
            {keywordDB.length > 0 && (
              <div className="mt-2.5">
                <p className="text-[11px] text-muted-foreground mb-1.5">Saran kata kunci tersimpan:</p>
                <div className="flex flex-wrap gap-1.5">
                  {keywordDB.filter(k => k.status === "Active" && !keywords.includes(k.keyword)).slice(0, 12).map(k => (
                    <button key={k.id} onClick={() => addKeyword(k.keyword)}
                      className="rounded-md border border-border bg-muted/40 px-2 py-1 text-xs hover:bg-muted">
                      + {k.keyword}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-1">
              <Label className="text-sm font-medium mb-1.5 block">Media Online</Label>
              <div className="max-h-44 overflow-y-auto scrollbar-thin rounded-lg border border-input p-2.5 space-y-1.5">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="checkbox" checked={mediaIds.length === 0} onChange={clearMedia} className="accent-primary" />
                  <span>Semua Media</span>
                </label>
                {mediaSources.map(m => (
                  <label key={m.id} className="flex items-center gap-2 text-sm cursor-pointer">
                    <input type="checkbox" checked={mediaIds.includes(m.id)} onChange={() => toggleMedia(m.id)} className="accent-primary" />
                    <span className="truncate">{m.nama_media}</span>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <Label className="text-sm font-medium mb-1.5 block">Cakupan Pencarian</Label>
              <Select value={scope} onValueChange={setScope}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SEARCH_SCOPES.map(option => (
                    <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-sm font-medium mb-1.5 block">Periode</Label>
              <Select value={preset} onValueChange={(v) => { setPreset(v); if (v !== "custom") { const p = periodePreset(v); setAwal(p.awal.split("T")[0]); setAkhir(p.akhir.split("T")[0]); } }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[["30_hari","30 Hari Terakhir"],["hari_ini","Hari Ini"],["minggu_ini","Minggu Ini"],["bulan_ini","Bulan Ini"],["tahun_ini","Tahun Ini"],["90_hari","90 Hari Terakhir"],["custom","Custom"]].map(([v,l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <div>
                <Label className="text-xs text-muted-foreground">Tanggal Awal</Label>
                <Input type="date" value={awal} onChange={e => { setAwal(e.target.value); setPreset("custom"); }} />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Tanggal Akhir</Label>
                <Input type="date" value={akhir} onChange={e => { setAkhir(e.target.value); setPreset("custom"); }} />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
            <div className="flex flex-col gap-1 text-xs">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 border border-success/30 px-2.5 py-1 text-success">
                  <RefreshCw className="h-3.5 w-3.5" /> Integrasi scraping: {integrationStatus}
                </span>
                <span className="text-muted-foreground">Sinkronkan berita terbaru dari Google News via Apify.</span>
              </div>
              {syncStatus && (
                <span className={`px-2.5 py-1 rounded-md ${syncStatus.active ? "text-primary" : "text-muted-foreground"}`}>
                  {syncStatus.active ? <Loader2 className="h-3 w-3 inline mr-1 animate-spin" /> : null}{syncStatus.msg}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={onSync} disabled={keywords.length === 0 || progress.active || discoveryLoading || syncStatus?.active} className="gap-2">
                {syncStatus?.active ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                Sinkronkan dari Apify
              </Button>
              <Button onClick={onSearch} disabled={keywords.length === 0 || progress.active || discoveryLoading} className="gap-2">
                {progress.active || discoveryLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                {discoveryLoading ? "Mencari & mengambil isi..." : "Cari & Monitor"}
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
                  {i < progress.step ? <CheckCircle2 className="h-4 w-4 text-success" /> :
                   i === progress.step ? <Loader2 className="h-4 w-4 animate-spin text-primary" /> :
                   <div className="h-4 w-4 rounded-full border-2 border-muted" />}
                  <span className={i <= progress.step ? "text-foreground" : "text-muted-foreground"}>{s}</span>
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
            <DialogDescription>Beri nama template. Kata kunci terpilih akan disimpan.</DialogDescription>
          </DialogHeader>
          <Input placeholder="Nama template" value={templateName} onChange={e => setTemplateName(e.target.value)} />
          <div className="flex flex-wrap gap-1.5">
            {keywords.map(k => <Badge key={k} variant="secondary">{k}</Badge>)}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSaveTpl(false)}>Batal</Button>
            <Button onClick={saveTemplate} disabled={!templateName.trim()}>Simpan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function setMediaIdsFn(props) {
  // helper untuk "Semua Media" — clear selection
  props.mediaIds && (window.__clearMedia ? window.__clearMedia() : null);
}

/* ============ RESULTS VIEW ============ */
function ResultsView({ results, mediaSources }) {
  const [search, setSearch] = useState("");
  const [fMedia, setFMedia] = useState("all");
  const [fTone, setFTone] = useState("all");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState(null);
  const [correct, setCorrect] = useState(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const pageSize = 10;

  const mediaName = (id) => mediaSources.find(m => m.id === id)?.nama_media || results.find(a => a.media_source_id === id)?.media_name || "-";

  const filtered = useMemo(() => {
    let r = results.filter(a => !a.is_duplicate);
    if (search) r = r.filter(a => (a.judul || "").toLowerCase().includes(search.toLowerCase()));
    if (fMedia !== "all") r = r.filter(a => a.media_source_id === fMedia);
    if (fTone !== "all") r = r.filter(a => effectiveTone(a) === fTone);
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
    filtered.forEach(a => { const t = effectiveTone(a); if (t) s[t] = (s[t]||0)+1; });
    return s;
  }, [filtered]);

  const crawlContent = async (a) => {
    const res = await base44.functions.invoke("crawlArticleContentFromApify", { article_id: a.id });
    const data = res?.data || res;
    if (data?.error) throw new Error(data.error);
    await logAudit("Ambil Isi Artikel", { entity_type: "NewsArticle", entity_id: a.id, detail: `${data.chars || 0} karakter via Apify` });
    window.location.reload();
  };

  const saveCorrection = async (tone) => {
    try {
      const me = await base44.auth.me();
      await base44.entities.NewsArticle.update(correct.id, {
        tone_final: tone, tone_reviewed: true,
        tone_reviewed_by: me?.full_name || me?.email || "User",
        tone_reviewed_at: new Date().toISOString()
      });
      await logAudit("Koreksi Tone Berita", { entity_type: "NewsArticle", entity_id: correct.id, detail: `${correct.tone || "N/A"} → ${tone}` });
      // update local
      const upd = (arr) => arr.map(a => a.id === correct.id ? { ...a, tone_final: tone, tone_reviewed: true, tone_reviewed_by: me?.full_name || me?.email || "User", tone_reviewed_at: new Date().toISOString() } : a);
      // results is parent state; we can't set it here easily — reload
      setCorrect(null);
      window.location.reload();
    } catch (e) { console.error(e); }
  };

  if (results.length === 0) {
    return <EmptyState icon={Newspaper} title="Belum ada hasil pencarian."
      description="Jalankan pencarian dari tab Pencarian Berita untuk melihat hasil monitoring." />;
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Newspaper} label="Total Berita" value={formatAngkaID(filtered.length)} />
        <StatCard icon={ThumbsUp} label="Positif" value={formatAngkaID(stats.Positive)} tone="positive" />
        <StatCard icon={Minus} label="Netral" value={formatAngkaID(stats.Neutral)} tone="neutral" />
        <StatCard icon={ThumbsDown} label="Negatif" value={formatAngkaID(stats.Negative)} tone="negative" />
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Cari judul berita…" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} className="pl-9" />
            </div>
            <Select value={fMedia} onValueChange={(v) => { setFMedia(v); setPage(1); }}>
              <SelectTrigger className="w-40"><SelectValue placeholder="Media" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Media</SelectItem>
                {mediaSources.map(m => <SelectItem key={m.id} value={m.id}>{m.nama_media}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={fTone} onValueChange={(v) => { setFTone(v); setPage(1); }}>
              <SelectTrigger className="w-36"><SelectValue placeholder="Tone" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Tone</SelectItem>
                <SelectItem value="Positive">Positif</SelectItem>
                <SelectItem value="Neutral">Netral</SelectItem>
                <SelectItem value="Negative">Negatif</SelectItem>
              </SelectContent>
            </Select>
            <Select value={sort} onValueChange={setSort}>
              <SelectTrigger className="w-40"><ArrowDownUp className="h-3.5 w-3.5 mr-1" /><SelectValue placeholder="Urutkan" /></SelectTrigger>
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
                  return (
                    <tr key={a.id} className="border-b border-border hover:bg-muted/30 cursor-pointer" onClick={() => setDetail(a)}>
                      <td className="px-3 py-3 text-muted-foreground">{(page - 1) * pageSize + i + 1}</td>
                      <td className="px-3 py-3 whitespace-nowrap text-muted-foreground">{formatTanggalShortID(a.tanggal)}</td>
                      <td className="px-3 py-3 max-w-[320px]">
                        <p className="font-medium line-clamp-2">{a.judul}</p>
                        {(a.kata_kunci || []).slice(0,2).map((k,j) => (
                          <span key={j} className="mr-1 text-[10px] text-muted-foreground">#{k}</span>
                        ))}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">{a.media_name || mediaName(a.media_source_id)}</td>
                      <td className="px-3 py-3"><ToneBadge tone={tone} reviewed={a.tone_reviewed} /></td>
                      <td className="px-3 py-3">
                        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${cl.cls}`}>{a.confidence_score ?? "N/A"} · {cl.label}</span>
                      </td>
                      <td className="px-3 py-3">
                        {a.url ? <a href={a.url} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} className="text-primary hover:underline"><ExternalLink className="h-4 w-4" /></a> : <span className="text-muted-foreground">-</span>}
                      </td>
                    </tr>
                  );
                })}
                {pageItems.length === 0 && (
                  <tr><td colSpan={7} className="px-3 py-10 text-center text-muted-foreground">Tidak ada berita sesuai filter.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {filtered.length > pageSize && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-border">
              <span className="text-xs text-muted-foreground">Menampilkan {(page-1)*pageSize+1}–{Math.min(page*pageSize, filtered.length)} dari {filtered.length}</span>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}><ChevronLeft className="h-4 w-4" /></Button>
                <span className="text-sm">Hal {page} / {totalPages}</span>
                <Button variant="outline" size="sm" disabled={page === totalPages} onClick={() => setPage(p => p + 1)}><ChevronRight className="h-4 w-4" /></Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <NewsDetailDialog article={detail} open={!!detail} onOpenChange={(o) => !o && setDetail(null)} onCorrectTone={(a) => { setDetail(null); setCorrect(a); }} onCrawlContent={crawlContent} mediaName={detail ? mediaName(detail.media_source_id) : ""} />

      <Dialog open={!!correct} onOpenChange={(o) => !o && setCorrect(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Koreksi Tone Berita</DialogTitle>
            <DialogDescription>{correct?.judul}</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Tone AI:</span><ToneBadge tone={correct?.tone} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {["Positive","Neutral","Negative"].map(t => (
              <Button key={t} variant="outline" onClick={() => saveCorrection(t)} className="flex-col h-auto py-3 gap-1">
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

/* ============ TONE VIEW ============ */
function ToneView({ results, toneStats, awal, akhir }) {
  const dominant = Object.entries(toneStats).sort((a,b)=>b[1]-a[1])[0];
  const donutData = [
    { name: "Positif", value: toneStats.Positive, key: "Positive" },
    { name: "Netral", value: toneStats.Neutral, key: "Neutral" },
    { name: "Negatif", value: toneStats.Negative, key: "Negative" },
  ].filter(d => d.value > 0);

  const trend = useMemo(() => {
    const map = {};
    results.forEach(a => { const k = dayKey(a.tanggal); const t = effectiveTone(a) || "Neutral"; map[k] = map[k] || { Positive:0, Neutral:0, Negative:0 }; if (t) map[k][t]++; });
    return Object.entries(map).sort((a,b)=>a[0].localeCompare(b[0])).map(([k,v]) => ({ date: formatTanggalShortID(k), ...v }));
  }, [results]);

  if (results.length === 0) return <EmptyState icon={Minus} title="Belum ada data tone." description="Jalankan pencarian untuk menganalisis tone berita." />;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard icon={Newspaper} label="Total Berita" value={formatAngkaID(results.length)} />
        <StatCard icon={ThumbsUp} label="Positif" value={formatAngkaID(toneStats.Positive)} tone="positive" />
        <StatCard icon={Minus} label="Netral" value={formatAngkaID(toneStats.Neutral)} tone="neutral" />
        <StatCard icon={ThumbsDown} label="Negatif" value={formatAngkaID(toneStats.Negative)} tone="negative" />
        <StatCard icon={Filter} label="Tone Dominan" value={dominant && dominant[1] > 0 ? toneLabel(dominant[0]) : "N/A"} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-base">Komposisi Tone</CardTitle></CardHeader>
          <CardContent>
            {donutData.length ? (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie data={donutData} dataKey="value" nameKey="name" innerRadius={60} outerRadius={100} paddingAngle={2}>
                    {donutData.map(d => <Cell key={d.key} fill={TONE_COLORS[d.key]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : <div className="h-[280px] flex items-center justify-center text-muted-foreground">Belum ada data.</div>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Tren Tone Berdasarkan Waktu</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={trend} margin={{ left: -20, right: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="Positive" name="Positif" stackId="1" stroke={TONE_COLORS.Positive} fill={TONE_COLORS.Positive} fillOpacity={0.5} />
                <Area type="monotone" dataKey="Neutral" name="Netral" stackId="1" stroke={TONE_COLORS.Neutral} fill={TONE_COLORS.Neutral} fillOpacity={0.5} />
                <Area type="monotone" dataKey="Negative" name="Negatif" stackId="1" stroke={TONE_COLORS.Negative} fill={TONE_COLORS.Negative} fillOpacity={0.5} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/* ============ STATS VIEW ============ */
function StatsView({ results }) {
  const perMedia = useMemo(() => {
    const map = {};
    results.forEach(a => {
      const n = a.media_name || "Unknown";
      map[n] = map[n] || { total: 0, Positive: 0, Neutral: 0, Negative: 0 };
      map[n].total++;
      const t = effectiveTone(a); if (t) map[n][t]++;
    });
    return Object.entries(map).map(([name, v]) => ({
      name, ...v,
      pctPos: v.total ? (v.Positive / v.total * 100) : 0,
      pctNeu: v.total ? (v.Neutral / v.total * 100) : 0,
      pctNeg: v.total ? (v.Negative / v.total * 100) : 0,
    })).sort((a,b)=>b.total-a.total);
  }, [results]);

  const topKeyword = useMemo(() => {
    const map = {};
    results.forEach(a => (a.kata_kunci||[]).forEach(k => map[k]=(map[k]||0)+1));
    return Object.entries(map).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([name,value])=>({name,value}));
  }, [results]);

  const topTopics = useMemo(() => {
    const map = {};
    results.forEach(a => (a.topik||[]).forEach(t => map[t]=(map[t]||0)+1));
    return Object.entries(map).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([name,value])=>({name,value}));
  }, [results]);

  if (results.length === 0) return <EmptyState icon={Newspaper} title="Belum ada statistik." description="Jalankan pencarian untuk melihat statistik media." />;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-base">Keyword Paling Banyak Ditemukan</CardTitle></CardHeader>
          <CardContent>
            {topKeyword.length ? (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={topKeyword} layout="vertical" margin={{ left: 30, right: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} width={130} />
                  <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="value" fill="var(--chart-3)" radius={[0,4,4,0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : <p className="text-sm text-muted-foreground">Belum ada data.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Topik Paling Sering Muncul</CardTitle></CardHeader>
          <CardContent>
            {topTopics.length ? (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={topTopics} layout="vertical" margin={{ left: 30, right: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} width={130} />
                  <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="value" fill="var(--primary)" radius={[0,4,4,0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : <p className="text-sm text-muted-foreground">Belum ada data topik.</p>}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Statistik per Media</CardTitle></CardHeader>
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
                {perMedia.map(m => (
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

  if (results.length === 0) return <EmptyState icon={FileText} title="Belum ada data untuk dilaporkan." description="Jalankan pencarian terlebih dahulu, lalu unduh laporan." />;

  const periode = `${formatTanggalID(awal)} s.d ${formatTanggalID(akhir)}`;
  const mediaLabel = mediaIds.length === 0 ? "Semua Media" : mediaIds.map(id => mediaSources.find(m=>m.id===id)?.nama_media).filter(Boolean).join(", ");
  const exec = `Pada periode ${formatTanggalID(awal)} sampai ${formatTanggalID(akhir)} terdapat ${results.length} pemberitaan terkait ${keywords.join(", ") || "(tanpa keyword)"} dari ${new Set(results.map(r=>r.media_name)).size} media yang dipantau. Sebanyak ${toneStats.Positive} berita memiliki tone positif, ${toneStats.Neutral} netral, dan ${toneStats.Negative} negatif. ${results.length ? `Media dengan jumlah pemberitaan terbanyak adalah ${results.reduce((acc,r)=>{const n=r.media_name||"?"; acc[n]=(acc[n]||0)+1; return acc;},{}) ? Object.entries(results.reduce((acc,r)=>{const n=r.media_name||"?"; acc[n]=(acc[n]||0)+1; return acc;},{})).sort((a,b)=>b[1]-a[1])[0][0] : ""}.` : ""}`;

  const detailRows = [["Tanggal","Judul","Media","URL","Keyword","Tone","Confidence","Analisis Isi"],
    ...results.map(r => [formatTanggalID(r.tanggal), r.judul, r.media_name, r.url, (r.kata_kunci||[]).join("; "), toneLabel(effectiveTone(r)), r.confidence_score ?? "", (r.analisis_isi||"").slice(0,200)])];

  const statRows = [
    ["Metric","Nilai"],
    ["Periode", periode], ["Keyword", keywords.join(", ")], ["Total Berita", results.length],
    ["Positif", toneStats.Positive], ["Netral", toneStats.Neutral], ["Negatif", toneStats.Negative],
  ];

  const doExport = async (fmt) => {
    setBusy(fmt);
    try {
      const base = {
        title: "Laporan Monitoring Media Online",
        periode, executiveSummary: exec,
        sections: [
          { title: "Ringkasan", items: [["Periode", periode], ["Keyword", keywords.join(", ")], ["Media", mediaLabel], ["Total Berita", results.length]] },
          { title: "Rekap Tone", items: [["Positif", toneStats.Positive], ["Netral", toneStats.Neutral], ["Negatif", toneStats.Negative]] },
        ],
        tables: [{ title: "Detail Berita", rows: detailRows }],
        fileName: `laporan_media_online_${awal}_${akhir}`,
      };
      if (fmt === "PDF") await exportPDF(base);
      if (fmt === "DOCX") await exportDOCX(base);
      if (fmt === "XLSX") await exportXLSX({
        reportId: "", fileName: `laporan_media_online_${awal}_${akhir}`,
        sheets: [{ name: "Summary", rows: statRows }, { name: "Detail Berita", rows: detailRows }]
      });
    } catch (e) { console.error(e); }
    setBusy("");
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-base">Executive Summary</CardTitle></CardHeader>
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
        <CardHeader><CardTitle className="text-base">Unduh Laporan</CardTitle></CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">Pilih format laporan. File akan diunduh dan dicatat di riwayat export.</p>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => doExport("PDF")} disabled={!!busy} className="gap-2">
              {busy === "PDF" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />} Download PDF
            </Button>
            <Button onClick={() => doExport("XLSX")} disabled={!!busy} variant="outline" className="gap-2">
              {busy === "XLSX" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />} Download XLSX (CSV)
            </Button>
            <Button onClick={() => doExport("DOCX")} disabled={!!busy} variant="outline" className="gap-2">
              {busy === "DOCX" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileType className="h-4 w-4" />} Download DOCX
            </Button>
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">Catatan: Format XLSX diekspor sebagai CSV multi-sheet (dibuka di Excel/Google Sheets). Format DOCX diekspor sebagai dokumen HTML (.doc) yang kompatibel dengan Word.</p>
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