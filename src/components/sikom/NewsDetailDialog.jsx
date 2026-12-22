import { toneStatusLabel } from "@/lib/tone-analysis";
import React, { useState } from "react";
import { effectiveTone, formatAngkaID, formatTanggalID, toneLabel } from "@/lib/sikom";
import ToneBadge from "@/components/sikom/ToneBadge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ExternalLink, Pencil, Globe, Loader2 } from "lucide-react";

const METRICS = [
  { key: "views", label: "Views" },
  { key: "page_views", label: "Page Views" },
  { key: "reach", label: "Reach" },
  { key: "impressions", label: "Impressions" },
  { key: "likes", label: "Likes" },
  { key: "comments", label: "Comments" },
  { key: "shares", label: "Shares" },
  { key: "saves", label: "Saves" },
  { key: "clicks", label: "Clicks" },
  { key: "interactions", label: "Interactions" },
  { key: "sessions", label: "Sessions" },
  { key: "engagement", label: "Engagement" },
  { key: "followers", label: "Followers" },
  { key: "users", label: "Users" },
];

export default function NewsDetailDialog({
  article,
  open,
  onOpenChange,
  onCorrectTone,
  onCrawlContent,
  mediaName,
}) {
  const [crawling, setCrawling] = useState(false);
  const [crawlMsg, setCrawlMsg] = useState("");
  if (!article) return null;

  const currentTone = effectiveTone(article);
  const needsReview =
    !article.tone_reviewed &&
    Boolean(
      article.ai_raw_result?.needs_review ||
      article.tone_analysis_status === "needs_review" ||
      (currentTone && article.confidence_score != null && article.confidence_score < 60),
    );
  const statusText = article.tone_reviewed
    ? "Sudah Direview"
    : !currentTone
      ? toneStatusLabel(article)
      : needsReview
        ? "Perlu Review"
        : "Terklasifikasi";
  const rawReason = String(
    article.tone_analysis_reason || article.ai_raw_result?.reason || "",
  ).trim();
  const displayReason =
    !currentTone && /minimal\s*200\s*karakter/i.test(rawReason)
      ? "Belum dianalisis; siap diklasifikasikan dengan aturan lokal."
      : rawReason;

  const handleCrawl = async () => {
    setCrawling(true);
    setCrawlMsg("");
    try {
      await onCrawlContent?.(article);
    } catch (e) {
      setCrawlMsg("Gagal: " + (e?.message || "error"));
    } finally {
      setCrawling(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="pr-8">{article.judul}</DialogTitle>
          <DialogDescription className="text-left">
            {mediaName || article.media_name} · {formatTanggalID(article.tanggal, true)}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap gap-2">
            <ToneBadge tone={currentTone} reviewed={article.tone_reviewed} />
            <span className="inline-flex items-center rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
              Confidence: {article.confidence_score ?? "N/A"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-muted/50 p-3">
            <Info label="Tone lokal" value={toneLabel(article.tone)} />
            <Info
              label="Tone Final"
              value={article.tone_reviewed ? toneLabel(article.tone_final) : "Belum direview"}
            />
            <Info
              label="Confidence"
              value={article.confidence_score != null ? `${article.confidence_score}/100` : "N/A"}
            />
            <Info label="Reviewer" value={article.tone_reviewed_by || "-"} />
            <Info
              label="Waktu Review"
              value={
                article.tone_reviewed_at ? formatTanggalID(article.tone_reviewed_at, true) : "-"
              }
            />
            <Info label="Status" value={statusText} />
          </div>

          {displayReason && (
            <p className="text-xs text-muted-foreground rounded-md border border-border bg-muted/30 px-3 py-2">
              {displayReason}
            </p>
          )}

          <Section title="Kata Kunci">
            <div className="flex flex-wrap gap-1.5">
              {(article.kata_kunci || []).map((k, i) => (
                <span key={i} className="rounded-md bg-primary/8 px-2 py-0.5 text-xs text-primary">
                  {k}
                </span>
              ))}
              {(!article.kata_kunci || article.kata_kunci.length === 0) && (
                <span className="text-muted-foreground">-</span>
              )}
            </div>
          </Section>

          <Section title="Analisis Isi (Ringkasan AI)">
            <p className="text-foreground/90 leading-relaxed">
              {article.analisis_isi ||
                "Ringkasan tidak tersedia karena isi artikel tidak dapat diakses."}
            </p>
          </Section>

          {article.isi && (
            <Section title="Isi Artikel / Metadata">
              <p className="whitespace-pre-line text-muted-foreground leading-relaxed max-h-48 overflow-y-auto scrollbar-thin">
                {article.isi}
              </p>
            </Section>
          )}

          <Section title="Topik">
            <div className="flex flex-wrap gap-1.5">
              {(article.topik || []).map((t, i) => (
                <span key={i} className="rounded-md border border-border px-2 py-0.5 text-xs">
                  {t}
                </span>
              ))}
              {(!article.topik || article.topik.length === 0) && (
                <span className="text-muted-foreground">-</span>
              )}
            </div>
          </Section>

          {article.url && (
            <a
              href={article.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline break-all"
            >
              <ExternalLink className="h-3.5 w-3.5 shrink-0" /> {article.url}
            </a>
          )}
        </div>

        <DialogFooter className="gap-2 flex-wrap">
          {article.url && onCrawlContent && (
            <Button variant="outline" onClick={handleCrawl} disabled={crawling} className="gap-2">
              {crawling ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Globe className="h-4 w-4" />
              )}
              Ambil Isi Lengkap
            </Button>
          )}
          {crawlMsg && <span className="self-center text-xs text-destructive">{crawlMsg}</span>}
          {article.url && (
            <Button variant="outline" asChild>
              <a href={article.url} target="_blank" rel="noopener noreferrer" className="gap-2">
                <ExternalLink className="h-4 w-4" /> Buka Artikel Asli
              </a>
            </Button>
          )}
          <Button onClick={() => onCorrectTone?.(article)} className="gap-2">
            <Pencil className="h-4 w-4" /> Koreksi Tone
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Info({ label, value }) {
  return (
    <div>
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium">{value}</dd>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div>
      <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h4>
      {children}
    </div>
  );
}

export { METRICS, formatAngkaID };
