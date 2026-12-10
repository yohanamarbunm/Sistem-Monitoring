import React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ExternalLink, Calendar, Radio, Users, Eye, Heart, MessageCircle, Bookmark, Share2, MousePointerClick, TrendingUp } from "lucide-react";
import { formatAngkaID, formatTanggalID } from "@/lib/sikom";

const METRICS = [
  { key: "followers", label: "Followers", icon: Users },
  { key: "views", label: "Views", icon: Eye },
  { key: "likes", label: "Likes", icon: Heart },
  { key: "comments", label: "Comments", icon: MessageCircle },
  { key: "shares", label: "Shares", icon: Share2 },
  { key: "saves", label: "Saves", icon: Bookmark },
  { key: "clicks", label: "Clicks", icon: MousePointerClick },
  { key: "interactions", label: "Interaksi", icon: TrendingUp },
];

function pick(c, keys) {
  for (const k of keys) if (c[k] != null) return c[k];
  return 0;
}

export default function ContentDetailDialog({ content, mediaName, open, onOpenChange }) {
  if (!content) return null;
  const judul = content.judul || content.caption || "(Tanpa judul)";
  const media = mediaName(content.media_source_id);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-lg leading-snug pr-6">{judul}</DialogTitle>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><Radio className="h-3.5 w-3.5" />{media}</span>
            <span className="inline-flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5" />{formatTanggalID(content.tanggal)}</span>
            {content.content_type && <Badge variant="secondary">{content.content_type}</Badge>}
          </div>
        </DialogHeader>

        {content.caption && content.judul && (
          <div className="rounded-lg bg-muted/40 p-3 text-sm leading-relaxed whitespace-pre-wrap">{content.caption}</div>
        )}

        <div>
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Metrik Konten</h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {METRICS.map(m => {
              const Icon = m.icon;
              const val = pick(content, [m.key, m.key === "followers" ? "users" : null, m.key === "views" ? "page_views" : null, m.key === "interactions" ? "sessions" : null].filter(Boolean));
              return (
                <div key={m.key} className="rounded-lg border border-border p-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mb-1">
                    <Icon className="h-3 w-3" />{m.label}
                  </div>
                  <div className="text-sm font-semibold">{formatAngkaID(val)}</div>
                </div>
              );
            })}
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          {content.url ? (
            <Button asChild className="gap-2"><a href={content.url} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" /> Buka Konten Asli</a></Button>
          ) : (
            <span className="text-xs text-muted-foreground">URL konten tidak tersedia</span>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}