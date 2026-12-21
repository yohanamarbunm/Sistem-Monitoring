import React, { useEffect, useState, useMemo } from "react";
import { Link } from "@/lib/navigation";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Newspaper,
  ThumbsUp,
  Minus,
  ThumbsDown,
  MousePointerClick,
  Radio,
  TrendingUp,
  AlertTriangle,
  Download,
  ArrowRight,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
  BarChart,
  Bar,
} from "recharts";
import PageHeader from "@/components/sikom/PageHeader";
import StatCard from "@/components/sikom/StatCard";
import ToneBadge from "@/components/sikom/ToneBadge";
import EmptyState from "@/components/sikom/EmptyState";
import FilterBar from "@/components/sikom/FilterBar";
import {
  formatAngkaID,
  formatTanggalID,
  formatTanggalShortID,
  periodePreset,
  effectiveTone,
  dayKey,
} from "@/lib/sikom";

const TONE_COLORS = {
  Positive: "var(--success)",
  Neutral: "var(--muted-foreground)",
  Negative: "var(--destructive)",
};

export default function Dashboard() {
  const [articles, setArticles] = useState([]);
  const [contents, setContents] = useState([]);
  const [mediaSources, setMediaSources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState(() => {
    const p = periodePreset("30_hari");
    return {
      mediaIds: [],
      awal: p.awal.split("T")[0],
      akhir: p.akhir.split("T")[0],
      preset: "30_hari",
    };
  });

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const [arts, conts, ms] = await Promise.all([
          base44.entities.NewsArticle.list("-tanggal", 500),
          base44.entities.SocialContent.list("-tanggal", 500),
          base44.entities.MediaSource.list(),
        ]);
        setArticles(arts || []);
        setContents(conts || []);
        setMediaSources(ms || []);
      } catch (e) {
        console.error(e);
      }
      setLoading(false);
    })();
  }, []);

  const awalISO = filter.awal + "T00:00:00";
  const akhirISO = filter.akhir + "T23:59:59";

  const fArticles = useMemo(
    () =>
      (articles || []).filter((a) => {
        const t = new Date(a.tanggal).getTime();
        if (t < new Date(awalISO).getTime() || t > new Date(akhirISO).getTime()) return false;
        if (a.is_duplicate) return false;
        return true;
      }),
    [articles, awalISO, akhirISO],
  );

  const fContents = useMemo(
    () =>
      (contents || []).filter((c) => {
        const t = new Date(c.tanggal).getTime();
        if (t < new Date(awalISO).getTime() || t > new Date(akhirISO).getTime()) return false;
        if (filter.mediaIds.length && !filter.mediaIds.includes(c.media_source_id)) return false;
        return true;
      }),
    [contents, awalISO, akhirISO, filter.mediaIds],
  );

  const toneStats = useMemo(() => {
    const s = { Positive: 0, Neutral: 0, Negative: 0 };
    fArticles.forEach((a) => {
      const t = effectiveTone(a);
      if (["Positive", "Neutral", "Negative"].includes(t)) s[t]++;
    });
    return s;
  }, [fArticles]);

  const totalInteraksi = useMemo(
    () => fContents.reduce((s, c) => s + (c.interactions || c.engagement || 0), 0),
    [fContents],
  );

  const trendNews = useMemo(() => {
    const map = {};
    fArticles.forEach((a) => {
      const k = dayKey(a.tanggal);
      const t = effectiveTone(a);
      if (!["Positive", "Neutral", "Negative"].includes(t)) return;
      map[k] = map[k] || { Positive: 0, Neutral: 0, Negative: 0 };
      map[k][t]++;
    });
    return Object.entries(map)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([k, v]) => ({ date: formatTanggalShortID(k), ...v }));
  }, [fArticles]);

  const trendContent = useMemo(() => {
    const map = {};
    fContents.forEach((c) => {
      const k = dayKey(c.tanggal);
      map[k] = (map[k] || 0) + 1;
    });
    return Object.entries(map)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([k, v]) => ({ date: formatTanggalShortID(k), konten: v }));
  }, [fContents]);

  const topMedia = useMemo(() => {
    const map = {};
    fArticles.forEach((a) => {
      const n = a.media_name || "Unknown";
      map[n] = (map[n] || 0) + 1;
    });
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, value]) => ({ name, value }));
  }, [fArticles]);

  const topKeyword = useMemo(() => {
    const map = {};
    fArticles.forEach((a) =>
      (a.kata_kunci || []).forEach((k) => {
        map[k] = (map[k] || 0) + 1;
      }),
    );
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, value]) => ({ name, value }));
  }, [fArticles]);

  const recentNews = useMemo(
    () => [...fArticles].sort((a, b) => new Date(b.tanggal) - new Date(a.tanggal)).slice(0, 6),
    [fArticles],
  );
  const negativeNews = useMemo(
    () =>
      fArticles
        .filter((a) => effectiveTone(a) === "Negative")
        .sort((a, b) => new Date(b.tanggal) - new Date(a.tanggal))
        .slice(0, 5),
    [fArticles],
  );

  const donutData = [
    { name: "Positif", value: toneStats.Positive, key: "Positive" },
    { name: "Netral", value: toneStats.Neutral, key: "Neutral" },
    { name: "Negatif", value: toneStats.Negative, key: "Negative" },
  ].filter((d) => d.value > 0);

  const isEmpty = fArticles.length === 0 && fContents.length === 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard Kehumasan"
        subtitle="Ringkasan monitoring media informasi & pemberitaan online"
        actions={
          <>
            <Button asChild variant="outline" className="gap-2">
              <Link to="/news-monitoring?tab=search">
                <Newspaper className="h-4 w-4" /> Monitoring Berita
              </Link>
            </Button>
            <Button asChild variant="outline" className="gap-2">
              <Link to="/media-monitoring?tab=dashboard">
                <Radio className="h-4 w-4" /> Monitoring Media
              </Link>
            </Button>
            <Button asChild className="gap-2">
              <Link to="/news-monitoring?tab=report">
                <Download className="h-4 w-4" /> Download Laporan
              </Link>
            </Button>
          </>
        }
      />

      <FilterBar mediaSources={mediaSources} onApply={setFilter} applyLabel="Terapkan Filter" />

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard icon={Radio} label="Total Konten Media" value={formatAngkaID(fContents.length)} />
        <StatCard
          icon={Newspaper}
          label="Total Berita Online"
          value={formatAngkaID(fArticles.length)}
        />
        <StatCard
          icon={ThumbsUp}
          label="Berita Positif"
          value={formatAngkaID(toneStats.Positive)}
          tone="positive"
        />
        <StatCard
          icon={Minus}
          label="Berita Netral"
          value={formatAngkaID(toneStats.Neutral)}
          tone="neutral"
        />
        <StatCard
          icon={ThumbsDown}
          label="Berita Negatif"
          value={formatAngkaID(toneStats.Negative)}
          tone="negative"
        />
        <StatCard
          icon={MousePointerClick}
          label="Total Interaksi"
          value={formatAngkaID(totalInteraksi)}
        />
      </div>

      {loading ? (
        <div className="py-20 text-center text-muted-foreground">Memuat data dashboard…</div>
      ) : isEmpty ? (
        <EmptyState
          icon={Newspaper}
          title="Belum ada data monitoring pada periode ini."
          description="Mulai monitoring media online atau sesuaikan filter periode untuk melihat data."
          action={
            <Button asChild className="gap-2">
              <Link to="/news-monitoring?tab=search">
                <ArrowRight className="h-4 w-4" /> Mulai Monitoring
              </Link>
            </Button>
          }
        />
      ) : (
        <>
          {/* Charts row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <TrendingUp className="h-4 w-4" /> Tren Konten Media
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={240}>
                  <AreaChart data={trendContent} margin={{ left: -20, right: 10, top: 5 }}>
                    <defs>
                      <linearGradient id="gKonten" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                    <Area
                      type="monotone"
                      dataKey="konten"
                      stroke="var(--primary)"
                      fill="url(#gKonten)"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Newspaper className="h-4 w-4" /> Tren Berita Online per Tone
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={240}>
                  <AreaChart data={trendNews} margin={{ left: -20, right: 10, top: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                    />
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

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Komposisi Tone Berita</CardTitle>
              </CardHeader>
              <CardContent>
                {donutData.length ? (
                  <ResponsiveContainer width="100%" height={240}>
                    <PieChart>
                      <Pie
                        data={donutData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={55}
                        outerRadius={85}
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
                  <div className="h-[240px] flex items-center justify-center text-sm text-muted-foreground">
                    Belum ada data tone.
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Top Media (Jumlah Berita)</CardTitle>
              </CardHeader>
              <CardContent>
                {topMedia.length ? (
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={topMedia} layout="vertical" margin={{ left: 20, right: 10 }}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="var(--border)"
                        horizontal={false}
                      />
                      <XAxis
                        type="number"
                        tick={{ fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        tick={{ fontSize: 10 }}
                        tickLine={false}
                        axisLine={false}
                        width={90}
                      />
                      <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                      <Bar dataKey="value" fill="var(--primary)" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-[240px] flex items-center justify-center text-sm text-muted-foreground">
                    Belum ada data.
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Top Keyword</CardTitle>
              </CardHeader>
              <CardContent>
                {topKeyword.length ? (
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={topKeyword} layout="vertical" margin={{ left: 20, right: 10 }}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="var(--border)"
                        horizontal={false}
                      />
                      <XAxis
                        type="number"
                        tick={{ fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        tick={{ fontSize: 10 }}
                        tickLine={false}
                        axisLine={false}
                        width={110}
                      />
                      <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                      <Bar dataKey="value" fill="var(--chart-3)" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-[240px] flex items-center justify-center text-sm text-muted-foreground">
                    Belum ada data.
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Recent + negative news */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Berita Terbaru</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {recentNews.length ? (
                  recentNews.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-start gap-3 rounded-lg border border-border p-3"
                    >
                      <ToneBadge tone={effectiveTone(a)} reviewed={a.tone_reviewed} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium line-clamp-2">{a.judul}</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {a.media_name} · {formatTanggalID(a.tanggal)}
                        </p>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">Belum ada berita.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2 text-destructive">
                  <AlertTriangle className="h-4 w-4" /> Berita Negatif Terbaru
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {negativeNews.length ? (
                  negativeNews.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3"
                    >
                      <span className="mt-0.5 inline-flex items-center rounded-full bg-destructive/15 px-2 py-0.5 text-[11px] font-medium text-destructive">
                        Berita Negatif Baru
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium line-clamp-2">{a.judul}</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {a.media_name} · {formatTanggalID(a.tanggal)}
                        </p>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Tidak ada berita negatif pada periode ini.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
