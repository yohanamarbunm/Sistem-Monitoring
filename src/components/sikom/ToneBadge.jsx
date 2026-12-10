import React from "react";
import { cn } from "@/lib/utils";
import { toneLabel } from "@/lib/sikom";

const MAP = {
  Positive: { cls: "bg-success/15 text-success border-success/30", dot: "bg-success" },
  Neutral: { cls: "bg-muted text-muted-foreground border-border", dot: "bg-muted-foreground" },
  Negative: { cls: "bg-destructive/15 text-destructive border-destructive/30", dot: "bg-destructive" },
};

export default function ToneBadge({ tone, reviewed = false, size = "sm" }) {
  if (!tone) return <span className="text-xs text-muted-foreground">Belum dianalisis</span>;
  const cfg = MAP[tone] || MAP.Neutral;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-medium",
        cfg.cls,
        size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", cfg.dot)} />
      {toneLabel(tone)}
      {reviewed && <span className="opacity-70">·</span>}
      {reviewed && <span className="opacity-80">Direview</span>}
    </span>
  );
}