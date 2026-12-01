"use client";

import { SEQUENTIAL } from "@/config/chart-theme";
import { cn } from "@/lib/utils";

/** Compact count heatmap (rows x columns), blue sequential: darker = more. */
export function Heatmap({
  rows,
  columns,
  value,
  rowTotal,
  highlight,
}: {
  rows: string[];
  columns: readonly string[];
  value: (row: string, column: string) => number;
  rowTotal?: (row: string) => number;
  /** Row to emphasise; the others fade so it can be compared at a glance. */
  highlight?: string;
}) {
  const max = Math.max(1, ...rows.flatMap((r) => columns.map((c) => value(r, c))));

  const cell = (v: number) => {
    if (v === 0) return { backgroundColor: "#fafafa", color: "#a1a1aa" };
    const step = Math.min(SEQUENTIAL.length - 1, 1 + Math.floor((v / max) * (SEQUENTIAL.length - 2)));
    return { backgroundColor: SEQUENTIAL[step], color: step >= 4 ? "#ffffff" : "#173f78" };
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-[3px] text-xs">
        <thead>
          <tr>
            <th />
            {columns.map((c) => (
              <th key={c} className="px-1 pb-1 text-center text-[11px] font-medium text-zinc-500">{c}</th>
            ))}
            {rowTotal && <th className="px-1 pb-1 text-right text-[11px] font-medium text-zinc-500">Total</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r} className={cn(highlight && r !== highlight && "opacity-45")}>
              <td className={cn("max-w-32 truncate pr-2 text-zinc-700", r === highlight && "font-semibold text-ink")} title={r}>
                {r === highlight && <span className="mr-1 inline-block size-1.5 rounded-full bg-brand-600 align-middle" />}
                {r}
              </td>
              {columns.map((c) => {
                const v = value(r, c);
                return (
                  <td
                    key={c}
                    title={`${r} · ${c}: ${v}`}
                    className="h-7 min-w-12 rounded-[4px] text-center font-medium tabular-nums"
                    style={cell(v)}
                  >
                    {v}
                  </td>
                );
              })}
              {rowTotal && <td className="pl-2 text-right font-semibold tabular-nums text-ink">{rowTotal(r)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 flex items-center justify-end gap-1.5 text-[11px] text-zinc-500">
        Fewer
        {SEQUENTIAL.slice(1).map((c) => <span key={c} className="h-2 w-4 rounded-sm" style={{ backgroundColor: c }} />)}
        More
      </div>
    </div>
  );
}
