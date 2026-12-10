import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "@/lib/navigation";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Radio, Users, Eye, MousePointerClick, TrendingUp, Search, ExternalLink,
  FileText, FileSpreadsheet, FileType, Loader2, BarChart3, GitCompare
} from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  BarChart, Bar, Legend, LineChart, Line
} from "recharts";
import PageHeader from "@/components/sikom/PageHeader";
import StatCard from "@/components/sikom/StatCard";
import EmptyState from "@/components/sikom/EmptyState";
import FilterBar from "@/components/sikom/FilterBar";
import ReportContentPreview from "@/components/sikom/ReportContentPreview";
import {
  formatAngkaID, formatTanggalID, formatTanggalShortID, periodePreset, dayKey
} from "@/lib/sikom";
import { exportPDF, exportXLSX, exportDOCX } from "@/lib/exporter";

const TABS = [
  { key: "dashboard", label: "Dashboard Media" },
  { key: "content", label: "Data Konten" },
  { key: "stats", label: "Statistik" },
  { key: "compare", label: "Perbandingan Media" },
  { key: "report", label: "Laporan" },
];

export default function MediaMonitoring() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "dashboard";
  const setTab = (t) => setParams({ tab: t }, { replace: true });

  const [contents, setContents] = useState([]);
  const [mediaSources, setMediaSources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState(() => {
    const p = periodePreset("30_hari");
    return { mediaIds: [], awal: p.awal.split("T")[0], akhir: p.akhir.split("T")[0], preset: "30_hari" };
  });

  useEffect(() => {
    (async () => {
      try {
        const [c, m] = await Promise.all([
          base44.entities.SocialContent.list("-tanggal", 500),
          base44.entities.MediaSource.list()
        ]);
        setContents(c || []);
        setMediaSources((m || []).filter(x => x.tipe_media !== "Media Online"));
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, []);

  const awalISO = filter.awal + "T00:00:00", akhirISO = filter.akhir + "T23:59:59";
  const mediaName = (id) => mediaSources.find(m => m.id === id)?.nama_media || "-";

  const fContents = useMemo(() => contents.filter(c => {
    const t = new Date(c.tanggal).getTime();
    if (t < new Date(awalISO).getTime() || t > new Date(akhirISO).getTime()) return false;
    if (filter.mediaIds.length && !filter.mediaIds.includes(c.media_source_id)) return false;
    return true;
  }), [contents, awalISO, akhirISO, filter.mediaIds]);

  const summary = useMemo(() => {
    const total = fContents.length;
    const followers = fContents.reduce((s,c)=>s+(c.followers||c.users||0),0);
    const views = fContents.reduce((s,c)=>s+(c.views||c.page_views||0),0);
    const interaksi = fContents.reduce((s,c)=>s+(c.interactions||c.engagement||0),0);
    return {
      total, followers, views, interaksi,
      avgViews: total ? Math.round(views/total) : 0,
      avgInteraksi: total ? Math.round(interaksi/total) : 0,
    };
  }, [fContents]);

  const trendKonten = useMemo(() => {
    const map = {};
    fContents.forEach(c => { const k = dayKey(c.tanggal); map[k]=(map[k]||0)+1; });
    return Object.entries(map).sort((a,b)=>a[0].localeCompare(b[0])).map(([k,v])=>({date:formatTanggalShortID(k),konten:v}));
  }, [fContents]);

  const trendViews = useMemo(() => {
    const map = {};
    fContents.forEach(c => { const k = dayKey(c.tanggal); map[k]=(map[k]||0)+(c.views||c.page_views||0); });
    return Object.entries(map).sort((a,b)=>a[0].localeCompare(b[0])).map(([k,v])=>({date:formatTanggalShortID(k),views:v}));
  }, [fContents]);

  const trendInteraksi = useMemo(() => {
    const map = {};
    fContents.forEach(c => { const k = dayKey(c.tanggal); map[k]=(map[k]||0)+(c.interactions||c.engagement||0); });
    return Object.entries(map).sort((a,b)=>a[0].localeCompare(b[0])).map(([k,v])=>({date:formatTanggalShortID(k),interaksi:v}));
  }, [fContents]);

  const perMedia = useMemo(() => {
    const map = {};
    fContents.forEach(c => {
      const id = c.media_source_id;
      map[id] = map[id] || { count:0, views:0, interaksi:0, followers:0 };
      map[id].count++;
      map[id].views += (c.views||c.page_views||0);
      map[id].interaksi += (c.interactions||c.engagement||0);
      map[id].followers = Math.max(map[id].followers, (c.followers||c.users||0));
    });
    return Object.entries(map).map(([id,v]) => ({
      id, name: mediaName(id), ...v,
      avgViews: v.count ? Math.round(v.views/v.count) : 0,
      avgInteraksi: v.count ? Math.round(v.interaksi/v.count) : 0,
    }));
  }, [fContents, mediaSources]);

  return (
    <div className="space-y-6">
      <PageHeader title="Monitoring Media Informasi" subtitle="Monitoring konten media informasi rumah sakit (Website, Instagram, Facebook, X)" />

      <div className="flex flex-wrap gap-1 border-b border-border">
        {TABS.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${tab === t.key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
            {t.label}
          </button>
        ))}
      </div>

      <FilterBar mediaSources={mediaSources} onApply={setFilter} applyLabel="Tampilkan Laporan" />

      {loading ? <div className="py-20 text-center text-muted-foreground">Memuat data…</div> :
        fContents.length === 0 ? (
          <EmptyState icon={Radio} title="Belum ada data konten pada periode ini."
            description="Lakukan sinkronisasi data media atau sesuaikan filter periode." />
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
              <StatCard icon={Radio} label="Total Konten" value={formatAngkaID(summary.total)} />
              <StatCard icon={Users} label="Followers/Users" value={formatAngkaID(summary.followers)} />
              <StatCard icon={Eye} label="Views/Page Views" value={formatAngkaID(summary.views)} />
              <StatCard icon={MousePointerClick} label="Interaksi/Sessions" value={formatAngkaID(summary.interaksi)} />
              <StatCard icon={TrendingUp} label="Rata-rata Views" value={formatAngkaID(summary.avgViews)} />
              <StatCard icon={MousePointerClick} label="Rata-rata Interaksi" value={formatAngkaID(summary.avgInteraksi)} />
            </div>

            {tab === "dashboard" && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <ChartCard title="Jumlah Konten per Waktu"><TrendChart data={trendKonten} dataKey="konten" color="hsl(175 100% 29%)" /></ChartCard>
                <ChartCard title="Views/Page Views per Waktu"><TrendChart data={trendViews} dataKey="views" color="hsl(187 89% 42%)" /></ChartCard>
                <ChartCard title="Interaksi per Waktu"><TrendChart data={trendInteraksi} dataKey="interaksi" color="hsl(174 76% 40%)" /></ChartCard>
                <ChartCard title="Pertumbuhan Followers/Users">
                  <ResponsiveContainer width="100%" height={240}>
                    <LineChart data={perMedia.map(m=>({name:m.name,followers:m.followers}))} margin={{left:-20,right:10}}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(185 24% 88%)" />
                      <XAxis dataKey="name" tick={{fontSize:10}} tickLine={false} axisLine={false} />
                      <YAxis tick={{fontSize:11}} tickLine={false} axisLine={false} />
                      <Tooltip contentStyle={{borderRadius:8,fontSize:12}} />
                      <Line type="monotone" dataKey="followers" stroke="hsl(175 100% 29%)" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </ChartCard>
              </div>
            )}

            {tab === "content" && <ContentTable contents={fContents} mediaName={mediaName} />}
            {tab === "stats" && <StatsTable perMedia={perMedia} />}
            {tab === "compare" && <CompareView perMedia={perMedia} />}
            {tab === "report" && (
              <div className="space-y-4">
                <ReportContentPreview contents={fContents} mediaName={mediaName} />
                <MediaReportView summary={summary} perMedia={perMedia} contents={fContents} mediaName={mediaName} filter={filter} />
              </div>
            )}
          </>
        )}
    </div>
  );
}

function ChartCard({ title, children }) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function TrendChart({ data, dataKey, color }) {
  const id = "g" + dataKey;
  return (
    <ResponsiveContainer width="100%" height={240}>
      <AreaChart data={data} margin={{left:-20,right:10,top:5}}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor={color} stopOpacity={0.3} /><stop offset="95%" stopColor={color} stopOpacity={0} /></linearGradient></defs>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(185 24% 88%)" />
        <XAxis dataKey="date" tick={{fontSize:11}} tickLine={false} axisLine={false} />
        <YAxis tick={{fontSize:11}} tickLine={false} axisLine={false} />
        <Tooltip contentStyle={{borderRadius:8,fontSize:12}} />
        <Area type="monotone" dataKey={dataKey} stroke={color} fill={`url(#${id})`} strokeWidth={2} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function ContentTable({ contents, mediaName }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [fType, setFType] = useState("all");
  const pageSize = 10;
  const types = useMemo(() => Array.from(new Set(contents.map(c=>c.content_type).filter(Boolean))), [contents]);
  let r = contents;
  if (search) r = r.filter(c => (c.judul||c.caption||"").toLowerCase().includes(search.toLowerCase()));
  if (fType !== "all") r = r.filter(c => c.content_type === fType);
  const totalPages = Math.max(1, Math.ceil(r.length/pageSize));
  const items = r.slice((page-1)*pageSize, page*pageSize);

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Cari konten…" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}} className="pl-9" />
          </div>
          <select value={fType} onChange={e=>{setFType(e.target.value);setPage(1);}} className="rounded-md border border-input bg-background px-3 text-sm h-9">
            <option value="all">Semua Jenis</option>
            {types.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div className="overflow-x-auto scrollbar-thin rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 border-b border-border">
              <tr className="text-left text-xs text-muted-foreground">
                <th className="px-3 py-3 font-medium">Tanggal</th>
                <th className="px-3 py-3 font-medium">Media</th>
                <th className="px-3 py-3 font-medium">Konten</th>
                <th className="px-3 py-3 font-medium">Jenis</th>
                <th className="px-3 py-3 font-medium text-right">Followers</th>
                <th className="px-3 py-3 font-medium text-right">Views</th>
                <th className="px-3 py-3 font-medium text-right">Interaksi</th>
                <th className="px-3 py-3 font-medium text-right">Engagement</th>
                <th className="px-3 py-3 font-medium">URL</th>
              </tr>
            </thead>
            <tbody>
              {items.map(c => (
                <tr key={c.id} className="border-b border-border hover:bg-muted/30">
                  <td className="px-3 py-3 whitespace-nowrap text-muted-foreground">{formatTanggalShortID(c.tanggal)}</td>
                  <td className="px-3 py-3 whitespace-nowrap">{mediaName(c.media_source_id)}</td>
                  <td className="px-3 py-3 max-w-[260px]"><p className="line-clamp-2">{c.judul || c.caption || "-"}</p></td>
                  <td className="px-3 py-3">{c.content_type || "-"}</td>
                  <td className="px-3 py-3 text-right">{formatAngkaID(c.followers||c.users)}</td>
                  <td className="px-3 py-3 text-right">{formatAngkaID(c.views||c.page_views)}</td>
                  <td className="px-3 py-3 text-right">{formatAngkaID(c.interactions||c.sessions)}</td>
                  <td className="px-3 py-3 text-right">{formatAngkaID(c.engagement)}</td>
                  <td className="px-3 py-3">{c.url ? <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline"><ExternalLink className="h-4 w-4" /></a> : "-"}</td>
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={9} className="px-3 py-10 text-center text-muted-foreground">Tidak ada konten.</td></tr>}
            </tbody>
          </table>
        </div>
        {r.length > pageSize && (
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Menampilkan {(page-1)*pageSize+1}–{Math.min(page*pageSize,r.length)} dari {r.length}</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page===1} onClick={()=>setPage(p=>p-1)}>Sebelumnya</Button>
              <span className="text-sm self-center">Hal {page}/{totalPages}</span>
              <Button variant="outline" size="sm" disabled={page===totalPages} onClick={()=>setPage(p=>p+1)}>Berikutnya</Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function StatsTable({ perMedia }) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Statistik per Media</CardTitle></CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 border-b border-border">
              <tr className="text-left text-xs text-muted-foreground">
                <th className="px-3 py-3 font-medium">Media</th>
                <th className="px-3 py-3 font-medium text-right">Total Konten</th>
                <th className="px-3 py-3 font-medium text-right">Total Views</th>
                <th className="px-3 py-3 font-medium text-right">Total Interaksi</th>
                <th className="px-3 py-3 font-medium text-right">Avg Views</th>
                <th className="px-3 py-3 font-medium text-right">Avg Interaksi</th>
                <th className="px-3 py-3 font-medium text-right">Followers</th>
              </tr>
            </thead>
            <tbody>
              {perMedia.map(m => (
                <tr key={m.id} className="border-b border-border">
                  <td className="px-3 py-3 font-medium">{m.name}</td>
                  <td className="px-3 py-3 text-right">{m.count}</td>
                  <td className="px-3 py-3 text-right">{formatAngkaID(m.views)}</td>
                  <td className="px-3 py-3 text-right">{formatAngkaID(m.interaksi)}</td>
                  <td className="px-3 py-3 text-right">{formatAngkaID(m.avgViews)}</td>
                  <td className="px-3 py-3 text-right">{formatAngkaID(m.avgInteraksi)}</td>
                  <td className="px-3 py-3 text-right">{formatAngkaID(m.followers)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function CompareView({ perMedia }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <ChartCard title="Perbandingan Total Views">
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={perMedia} margin={{left:-20,right:10}}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(185 24% 88%)" />
            <XAxis dataKey="name" tick={{fontSize:10}} tickLine={false} axisLine={false} />
            <YAxis tick={{fontSize:11}} tickLine={false} axisLine={false} />
            <Tooltip contentStyle={{borderRadius:8,fontSize:12}} />
            <Bar dataKey="views" name="Views" fill="hsl(187 89% 42%)" radius={[4,4,0,0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
      <ChartCard title="Perbandingan Total Interaksi">
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={perMedia} margin={{left:-20,right:10}}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(185 24% 88%)" />
            <XAxis dataKey="name" tick={{fontSize:10}} tickLine={false} axisLine={false} />
            <YAxis tick={{fontSize:11}} tickLine={false} axisLine={false} />
            <Tooltip contentStyle={{borderRadius:8,fontSize:12}} />
            <Bar dataKey="interaksi" name="Interaksi" fill="hsl(174 76% 40%)" radius={[4,4,0,0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><GitCompare className="h-4 w-4" /> Performa Antar Media</CardTitle></CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={perMedia} margin={{left:-20,right:10}}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(185 24% 88%)" />
              <XAxis dataKey="name" tick={{fontSize:10}} tickLine={false} axisLine={false} />
              <YAxis tick={{fontSize:11}} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{borderRadius:8,fontSize:12}} />
              <Legend wrapperStyle={{fontSize:12}} />
              <Bar dataKey="views" name="Views" fill="hsl(187 89% 42%)" radius={[4,4,0,0]} />
              <Bar dataKey="interaksi" name="Interaksi" fill="hsl(174 76% 40%)" radius={[4,4,0,0]} />
              <Bar dataKey="count" name="Konten" fill="hsl(175 100% 29%)" radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}

function MediaReportView({ summary, perMedia, contents, mediaName, filter }) {
  const [busy, setBusy] = useState("");
  const periode = `${formatTanggalID(filter.awal)} s.d ${formatTanggalID(filter.akhir)}`;
  const exec = `Pada periode ${periode} terdapat ${summary.total} konten media informasi. Total followers/users ${formatAngkaID(summary.followers)}, total views ${formatAngkaID(summary.views)}, dan total interaksi ${formatAngkaID(summary.interaksi)}. Rata-rata views per konten ${formatAngkaID(summary.avgViews)} dan rata-rata interaksi ${formatAngkaID(summary.avgInteraksi)}.`;

  const doExport = async (fmt) => {
    setBusy(fmt);
    try {
      const base = {
        title: "Laporan Monitoring Media Informasi",
        periode, executiveSummary: exec,
        sections: [
          { title: "Ringkasan Performa", items: [["Total Konten", summary.total], ["Followers/Users", formatAngkaID(summary.followers)], ["Views", formatAngkaID(summary.views)], ["Interaksi", formatAngkaID(summary.interaksi)], ["Rata-rata Views", formatAngkaID(summary.avgViews)], ["Rata-rata Interaksi", formatAngkaID(summary.avgInteraksi)]] },
        ],
        tables: [
          { title: "Statistik Media", rows: [["Media","Total Konten","Views","Interaksi","Followers"], ...perMedia.map(m=>[m.name,m.count,formatAngkaID(m.views),formatAngkaID(m.interaksi),formatAngkaID(m.followers)])] },
          { title: "Detail Konten", rows: [["Tanggal","Media","Konten","Jenis","Views","Interaksi"], ...contents.slice(0,200).map(c=>[formatTanggalID(c.tanggal),mediaName(c.media_source_id),(c.judul||c.caption||"").slice(0,80),c.content_type||"-",formatAngkaID(c.views||c.page_views),formatAngkaID(c.interactions||c.sessions)])] },
        ],
        fileName: `laporan_media_informasi_${filter.awal}_${filter.akhir}`,
      };
      if (fmt === "PDF") await exportPDF(base);
      if (fmt === "DOCX") await exportDOCX(base);
      if (fmt === "XLSX") await exportXLSX({
        reportId: "", fileName: `laporan_media_informasi_${filter.awal}_${filter.akhir}`,
        sheets: [
          { name: "Summary", rows: [["Metric","Nilai"],["Periode",periode],["Total Konten",summary.total],["Followers",formatAngkaID(summary.followers)],["Views",formatAngkaID(summary.views)],["Interaksi",formatAngkaID(summary.interaksi)]] },
          { name: "Statistik Media", rows: [["Media","Konten","Views","Interaksi","Followers"], ...perMedia.map(m=>[m.name,m.count,formatAngkaID(m.views),formatAngkaID(m.interaksi),formatAngkaID(m.followers)])] },
          { name: "Detail Konten", rows: [["Tanggal","Media","Konten","Jenis","Views","Interaksi"], ...contents.slice(0,200).map(c=>[formatTanggalID(c.tanggal),mediaName(c.media_source_id),(c.judul||c.caption||"").slice(0,80),c.content_type||"-",formatAngkaID(c.views||c.page_views),formatAngkaID(c.interactions||c.sessions)])] },
        ]
      });
    } catch (e) { console.error(e); }
    setBusy("");
  };

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Unduh Laporan Media Informasi</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-lg bg-muted/50 p-4 text-sm leading-relaxed">{exec}</div>
        <div className="flex flex-wrap gap-3">
          <Button onClick={()=>doExport("PDF")} disabled={!!busy} className="gap-2">{busy==="PDF"?<Loader2 className="h-4 w-4 animate-spin"/>:<FileText className="h-4 w-4" />} Download PDF</Button>
          <Button onClick={()=>doExport("XLSX")} disabled={!!busy} variant="outline" className="gap-2">{busy==="XLSX"?<Loader2 className="h-4 w-4 animate-spin"/>:<FileSpreadsheet className="h-4 w-4" />} Download XLSX (CSV)</Button>
          <Button onClick={()=>doExport("DOCX")} disabled={!!busy} variant="outline" className="gap-2">{busy==="DOCX"?<Loader2 className="h-4 w-4 animate-spin"/>:<FileType className="h-4 w-4" />} Download DOCX</Button>
        </div>
        <p className="text-[11px] text-muted-foreground">XLSX diekspor sebagai CSV multi-sheet; DOCX sebagai dokumen HTML (.doc) kompatibel Word.</p>
      </CardContent>
    </Card>
  );
}