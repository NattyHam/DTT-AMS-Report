"use client";

import { useState, type ReactNode } from "react";

import { Legend } from "@/components/ui/section";
import { CHART_COLORS } from "@/config/chart-theme";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Ranked bars: one value per row, label on the left, value at the end */
/* ------------------------------------------------------------------ */

export interface RankedItem {
  name: string;
  count: number;
  /** Optional colour (e.g. severity); defaults to the neutral magnitude colour. */
  color?: string;
  hint?: string;
}

export function RankedBars({
  items,
  total,
  limit,
  sort = true,
  labelWidth = "w-40",
  formatLabel = (name) => name,
}: {
  items: RankedItem[];
  /** Denominator for the percentage; defaults to the sum of counts. */
  total?: number;
  /** Show the first N with a "show all" toggle. */
  limit?: number;
  sort?: boolean;
  labelWidth?: string;
  formatLabel?: (name: string) => ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const rows = sort ? [...items].sort((a, b) => b.count - a.count) : items;
  const shown = limit && !expanded ? rows.slice(0, limit) : rows;
  const max = Math.max(1, ...rows.map((r) => r.count));
  const sum = total ?? rows.reduce((s, r) => s + r.count, 0);

  if (rows.length === 0) return <p className="py-6 text-center text-xs text-zinc-400">No data</p>;

  return (
    <div className="space-y-1.5">
      {shown.map((item) => {
        const pct = sum ? (item.count / sum) * 100 : 0;
        return (
          <div
            key={item.name}
            className="group grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-md px-1 py-0.5 hover:bg-zinc-50"
            title={`${item.name}: ${item.count.toLocaleString()} (${pct.toFixed(1)}%)${item.hint ? `\n${item.hint}` : ""}`}
          >
            <span className={cn("truncate text-xs text-zinc-700", labelWidth)}>{formatLabel(item.name)}</span>
            <div className="h-3.5 rounded-[3px] bg-zinc-100">
              <div
                className="h-full rounded-[3px] transition-[width]"
                style={{ width: `${(item.count / max) * 100}%`, backgroundColor: item.color ?? CHART_COLORS.primary }}
              />
            </div>
            <span className="w-20 text-right text-xs tabular-nums text-zinc-500">
              <span className="font-medium text-ink">{item.count.toLocaleString()}</span> · {pct.toFixed(0)}%
            </span>
          </div>
        );
      })}
      {limit && rows.length > limit && (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="px-1 pt-1 text-xs font-medium text-brand-700 hover:underline"
        >
          {expanded ? "Show less" : `Show all ${rows.length}`}
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Stacked bars: each row split into segments (e.g. Closed / CF)       */
/* ------------------------------------------------------------------ */

export interface StackSegment {
  key: string;
  label: string;
  color: string;
}

export interface StackRow {
  name: string;
  values: Record<string, number>;
}

export function StackedBars({
  rows,
  segments,
  labelWidth = "w-28",
  showLegend = true,
  /** "count" scales bars to the largest row; "share" makes every row 100% wide. */
  mode = "count",
  highlight,
}: {
  rows: StackRow[];
  segments: StackSegment[];
  labelWidth?: string;
  showLegend?: boolean;
  mode?: "count" | "share";
  /** Row name to emphasise (e.g. the company picked in the filter). */
  highlight?: string;
}) {
  const totals = rows.map((r) => segments.reduce((s, seg) => s + (r.values[seg.key] ?? 0), 0));
  const max = Math.max(1, ...totals);

  if (rows.length === 0) return <p className="py-6 text-center text-xs text-zinc-400">No data</p>;

  return (
    <div className="space-y-3">
      {showLegend && (
        <Legend
          items={segments.map((s) => ({
            label: s.label,
            color: s.color,
            value: rows.reduce((sum, r) => sum + (r.values[s.key] ?? 0), 0).toLocaleString(),
          }))}
        />
      )}
      <div className="space-y-1.5">
        {rows.map((row, i) => {
          const total = totals[i];
          const width = mode === "share" ? 100 : (total / max) * 100;
          return (
            <div
              key={row.name}
              className={cn(
                "grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-md px-1 py-0.5 hover:bg-zinc-50",
                highlight && (row.name === highlight ? "bg-brand-50 ring-1 ring-brand-200" : "opacity-60")
              )}
            >
              <span className={cn("truncate text-xs text-zinc-700", labelWidth, row.name === highlight && "font-semibold text-ink")} title={row.name}>{row.name}</span>
              <div className="h-3.5">
                <div className="flex h-full gap-[2px]" style={{ width: `${width}%` }}>
                  {segments.map((seg) => {
                    const v = row.values[seg.key] ?? 0;
                    if (!v) return null;
                    return (
                      <div
                        key={seg.key}
                        className="h-full first:rounded-l-[3px] last:rounded-r-[3px]"
                        style={{ width: `${(v / total) * 100}%`, backgroundColor: seg.color }}
                        title={`${row.name} · ${seg.label}: ${v.toLocaleString()} (${((v / total) * 100).toFixed(1)}%)`}
                      />
                    );
                  })}
                </div>
              </div>
              <span className="w-10 text-right text-xs font-medium tabular-nums text-ink">{total.toLocaleString()}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** One horizontal 100% bar for a simple split (e.g. Within vs Beyond). */
export function SplitBar({ segments }: { segments: { label: string; value: number; color: string }[] }) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  return (
    <div className="space-y-2">
      <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-full bg-zinc-100">
        {segments.map((s) =>
          s.value > 0 ? (
            <div key={s.label} title={`${s.label}: ${s.value}`} style={{ width: `${(s.value / total) * 100}%`, backgroundColor: s.color }} />
          ) : null
        )}
      </div>
      <Legend items={segments.map((s) => ({ label: s.label, color: s.color, value: `${s.value.toLocaleString()} · ${((s.value / total) * 100).toFixed(0)}%` }))} />
    </div>
  );
}
