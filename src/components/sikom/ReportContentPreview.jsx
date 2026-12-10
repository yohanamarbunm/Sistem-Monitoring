import React, { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Eye, Images, Film, FileImage, LayoutGrid } from "lucide-react";
import { formatAngkaID, formatTanggalShortID } from "@/lib/sikom";
import ContentDetailDialog from "@/components/sikom/ContentDetailDialog";

const TYPE_GROUPS = [
  { match: /story/i, label: "Story", icon: FileImage, color: "bg-primary/10 text-primary border-primary/25" },
  { match: /reel/i, label: "Reels", icon: Film, color: "bg-success/10 text-success border-success/25" },
  { match: /(foto|infografis|infografik|gambar|image|post|posting)/i, label: "Postingan Foto/Infografis", icon: Images, color: "bg-accent text-accent-foreground border-border" },
];

function categorize(type) {
  if (!type) return "Lainnya";
  for (const g of TYPE_GROUPS) if (g.match.test(type)) return g.label;
  return "Lainnya";
}

const CATEGORY_ORDER = ["Story", "Reels", "Postingan Foto/Infografis", "Lainnya"];

export default function ReportContentPreview({ contents, mediaName }) {
  const [active, setActive] = useState("all");
  const [selected, setSelected] = useState(null);

  const byCategory = useMemo(() => {
    const map = {};
    contents.forEach(c => {
      const cat = categorize(c.content_type);
      (map[cat] = map[cat] || []).push(c);
    });
    return map;
  }, [contents]);

  const categories = CATEGORY_ORDER.filter(c => byCategory[c] && byCategory[c].length);

  const shown = active === "all" ? contents : (byCategory[active] || []);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <LayoutGrid className="h-4 w-4" /> Daftar Konten per Jenis
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Category summary chips */}
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setActive("all")}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${active === "all" ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-muted border-border"}`}>
            Semua ({contents.length})
          </button>
          {categories.map(cat => {
            const Icon = TYPE_GROUPS.find(g => g.label === cat)?.icon || FileImage;
            return (
              <button key={cat} onClick={() => setActive(cat)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${active === cat ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-muted border-border"}`}>
                <Icon className="h-3 w-3" />{cat} ({byCategory[cat].length})
              </button>
            );
          })}
        </div>

        {/* Content table */}
        <div className="overflow-x-auto scrollbar-thin rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 border-b border-border">
              <tr className="text-left text-xs text-muted-foreground">
                <th className="px-3 py-3 font-medium">No</th>
                <th className="px-3 py-3 font-medium">Tanggal</th>
                <th className="px-3 py-3 font-medium">Media</th>
                <th className="px-3 py-3 font-medium">Konten</th>
                <th className="px-3 py-3 font-medium">Jenis</th>
                <th className="px-3 py-3 font-medium text-right">Views</th>
                <th className="px-3 py-3 font-medium text-right">Interaksi</th>
                <th className="px-3 py-3 font-medium text-center">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c, i) => {
                const cat = categorize(c.content_type);
                return (
                  <tr key={c.id} className="border-b border-border hover:bg-muted/30">
                    <td className="px-3 py-3 text-muted-foreground">{i + 1}</td>
                    <td className="px-3 py-3 whitespace-nowrap text-muted-foreground">{formatTanggalShortID(c.tanggal)}</td>
                    <td className="px-3 py-3 whitespace-nowrap">{mediaName(c.media_source_id)}</td>
                    <td className="px-3 py-3 max-w-[280px]"><p className="line-clamp-2">{c.judul || c.caption || "-"}</p></td>
                    <td className="px-3 py-3">
                      <Badge variant="outline" className="text-[11px]">{c.content_type || cat}</Badge>
                    </td>
                    <td className="px-3 py-3 text-right">{formatAngkaID(c.views || c.page_views)}</td>
                    <td className="px-3 py-3 text-right">{formatAngkaID(c.interactions || c.sessions)}</td>
                    <td className="px-3 py-3 text-center">
                      <Button size="sm" variant="outline" className="gap-1.5 h-7" onClick={() => setSelected(c)}>
                        <Eye className="h-3.5 w-3.5" /> Lihat
                      </Button>
                    </td>
                  </tr>
                );
              })}
              {shown.length === 0 && <tr><td colSpan={8} className="px-3 py-10 text-center text-muted-foreground">Tidak ada konten.</td></tr>}
            </tbody>
          </table>
        </div>
      </CardContent>

      <ContentDetailDialog content={selected} mediaName={mediaName} open={!!selected} onOpenChange={(o) => !o && setSelected(null)} />
    </Card>
  );
}