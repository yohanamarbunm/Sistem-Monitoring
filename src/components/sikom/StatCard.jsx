import React from "react";
import { cn } from "@/lib/utils";
import { ArrowUpRight, ArrowDownRight, Minus } from "lucide-react";

export default function StatCard({ icon: Icon, label, value, delta, deltaLabel, tone = "neutral", hint }) {
  const toneCls = {
    positive: "text-success",
    negative: "text-destructive",
    neutral: "text-muted-foreground",
  }[tone];

  const DeltaIcon = delta === null || delta === undefined ? null : delta > 0 ? ArrowUpRight : delta < 0 ? ArrowDownRight : Minus;
  const deltaTone = delta === null || delta === undefined ? "neutral" : delta > 0 ? "positive" : delta < 0 ? "negative" : "neutral";

  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-muted-foreground truncate">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-foreground">{value}</p>
        </div>
        {Icon && (
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/8 text-primary shrink-0">
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
      {(delta !== null && delta !== undefined) && (
        <div className="mt-3 flex items-center gap-1.5 text-xs">
          <span className={cn("inline-flex items-center gap-0.5 font-medium", toneCls)}>
            {DeltaIcon && <DeltaIcon className="h-3.5 w-3.5" />}
            {delta > 0 ? "+" : ""}{delta}%
          </span>
          <span className="text-muted-foreground">{deltaLabel || "vs periode sebelumnya"}</span>
        </div>
      )}
      {hint && <p className="mt-1.5 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}