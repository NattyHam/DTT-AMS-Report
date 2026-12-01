"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search, Sparkles } from "lucide-react";

import { CARD } from "@/components/ui/section";
import { Tabs } from "@/components/ui/tabs";
import { useWorkspace } from "@/components/workspace/workspace-context";
import { LEVEL_COLORS, cellHighlight } from "@/components/ui/levels";
import { cn } from "@/lib/utils";
import { isMissing } from "@/modules/profiling/missing-values";
import {
  LEVEL_ORDER,
  WARNING_CATALOG,
  type RowWarning,
  type WarningLevel,
  type WarningType,
} from "@/modules/data-quality/warnings";

type PreviewTab = "all" | "issues";
type LevelFilter = "all" | WarningLevel;

const PAGE_SIZES = [25, 50, 100];

const worstLevel = (warnings: RowWarning[]): WarningLevel | null =>
  warnings.length === 0
    ? null
    : warnings.reduce((a, b) => (LEVEL_ORDER[b.level] < LEVEL_ORDER[a.level] ? b : a)).level;

/** Level tag: coloured dot + label, with an "AI" chip when the AI review found it. */
function LevelTag({ warning }: { warning: RowWarning }) {
  const c = LEVEL_COLORS[warning.level];
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset"
        style={{ backgroundColor: c.tint, color: c.text, ["--tw-ring-color" as string]: c.ring }}
      >
        <span className="size-1.5 rounded-full" style={{ backgroundColor: c.solid }} />
        {WARNING_CATALOG[warning.type].label}
      </span>
      {warning.byAI && (
        <span className="inline-flex items-center gap-0.5 rounded bg-ink px-1.5 py-0.5 text-[10px] font-semibold text-white" title="Found by the AI content review">
          <Sparkles className="size-2.5" /> AI
        </span>
      )}
      {warning.uncertain && <span className="text-[10px] font-medium text-zinc-500">needs review</span>}
    </span>
  );
}

function WarningItem({ warning }: { warning: RowWarning }) {
  return (
    <div className="space-y-1">
      <LevelTag warning={warning} />
      <p className="text-xs leading-snug text-zinc-700">{warning.message}</p>
      {warning.suggestion && (
        <p className="text-xs text-zinc-500">
          Suggested: <span className="font-semibold text-ink">{warning.suggestion}</span>
        </p>
      )}
    </div>
  );
}

export default function DataPreview() {
  const { rows, profile, issues, check } = useWorkspace();

  const [tab, setTab] = useState<PreviewTab>("issues");
  const [level, setLevel] = useState<LevelFilter>("all");
  const [type, setType] = useState<WarningType | "all">("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const columns = useMemo(() => profile?.columns.map((c) => c.name) ?? [], [profile]);

  const typeCounts = useMemo(() => {
    const map = new Map<WarningType, number>();
    issues.forEach((row) =>
      new Set(row.warnings.map((w) => w.type)).forEach((t) => map.set(t, (map.get(t) ?? 0) + 1))
    );
    return map;
  }, [issues]);

  /** Warnings that pass the level / type filters, per row. */
  const filteredWarnings = useMemo(() => {
    const map = new Map<number, RowWarning[]>();
    issues.forEach((row) => {
      const kept = row.warnings.filter(
        (w) => (level === "all" || w.level === level) && (type === "all" || w.type === type)
      );
      if (kept.length) map.set(row.rowIndex, kept);
    });
    return map;
  }, [issues, level, type]);

  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base =
      tab === "all"
        ? rows.map((_, i) => i)
        : [...filteredWarnings.keys()].sort((a, b) => a - b);

    return q
      ? base.filter((i) => columns.some((c) => (rows[i][c] ?? "").toLowerCase().includes(q)))
      : base;
  }, [tab, rows, filteredWarnings, query, columns]);

  const totalPages = Math.max(1, Math.ceil(visibleRows.length / pageSize));
  const current = Math.min(page, totalPages);
  const pageRows = visibleRows.slice((current - 1) * pageSize, current * pageSize);

  const reset = () => setPage(1);

  if (!profile) return null;

  const issueTypes = (Object.keys(WARNING_CATALOG) as WarningType[]).filter((t) => typeCounts.get(t));

  return (
    <section className={CARD}>
      <div className="space-y-4 px-6 pt-4">
        <Tabs
          value={tab}
          onChange={(t) => { setTab(t); reset(); }}
          items={[
            { value: "issues", label: "Rows with Issues", count: filteredWarnings.size },
            { value: "all", label: "All Records", count: rows.length },
          ]}
        />

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-3 pb-4">
          <label className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -tranzinc-y-1/2 text-zinc-400" />
            <input
              value={query}
              onChange={(e) => { setQuery(e.target.value); reset(); }}
              placeholder="Search any value, e.g. Tracking ID or company"
              className="w-full rounded-lg border border-zinc-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-zinc-400"
            />
          </label>

          <Tabs
            variant="pill"
            value={level}
            onChange={(l) => { setLevel(l); reset(); }}
            items={[
              { value: "all", label: "All Levels" },
              { value: "error", label: "Errors" },
              { value: "warning", label: "Warnings" },
              { value: "info", label: "Info" },
            ]}
          />

          <select
            value={type}
            onChange={(e) => { setType(e.target.value as WarningType | "all"); reset(); }}
            className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm"
          >
            <option value="all">All Warning Types</option>
            {issueTypes.map((t) => (
              <option key={t} value={t}>
                {WARNING_CATALOG[t].label} ({typeCounts.get(t)})
              </option>
            ))}
          </select>
        </div>

        {check.checked === 0 && (
          <p className="-mt-2 pb-3 text-xs text-zinc-500">
            <Sparkles className="mr-1 inline size-3 text-ink" />
            AI content warnings appear here after you run the AI review on the Quality & Profile page.
          </p>
        )}

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-4 border-t border-zinc-100 py-3 text-xs text-zinc-600">
          <span className="font-semibold text-zinc-700">Legend</span>
          {(["error", "warning", "info"] as WarningLevel[]).map((l) => (
            <span key={l} className="inline-flex items-center gap-1.5">
              <span className="h-3.5 w-5 rounded-[3px]" style={cellHighlight(l)} /> {LEVEL_COLORS[l].label}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex items-center gap-0.5 rounded bg-ink px-1.5 py-0.5 text-[10px] font-semibold text-white"><Sparkles className="size-2.5" /> AI</span> found by the AI review
          </span>
          <span className="text-zinc-400">Hover a highlighted cell to see why.</span>
        </div>
      </div>

      {/* Table */}
      {pageRows.length === 0 ? (
        <div className="border-t border-zinc-100 py-16 text-center">
          <p className="font-medium text-zinc-800">
            {tab === "issues" && !query ? "No rows match these filters" : "No matching rows"}
          </p>
          <p className="mt-1 text-sm text-zinc-500">Try another level, warning type or search.</p>
        </div>
      ) : (
        <div className="max-h-[70vh] overflow-auto border-t border-zinc-100">
          <table className="w-full min-w-max border-separate border-spacing-0 text-left text-sm">
            <thead className="sticky top-0 z-10 bg-zinc-50 text-xs text-zinc-500">
              <tr>
                <th className="sticky left-0 z-10 border-b border-zinc-200 bg-zinc-50 px-3 py-2.5 font-semibold">Row</th>
                <th className="border-b border-zinc-200 px-3 py-2.5 font-medium">
                  {tab === "issues" ? "Issues" : "Flags"}
                </th>
                {columns.map((c) => (
                  <th key={c} className="whitespace-nowrap border-b border-zinc-200 px-3 py-2.5 font-semibold text-zinc-600">{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((rowIndex) => {
                const row = rows[rowIndex];
                const rowWarnings = filteredWarnings.get(rowIndex) ?? [];
                const allWarnings = issues.get(rowIndex)?.warnings ?? [];
                const rowLevel = worstLevel(tab === "issues" ? rowWarnings : allWarnings);

                return (
                  <tr key={rowIndex} className="align-top hover:bg-zinc-50/60">
                    <td
                      className="sticky left-0 border-b border-zinc-100 bg-white px-3 py-2.5 tabular-nums text-zinc-500"
                      style={rowLevel ? { boxShadow: `inset 3px 0 0 ${LEVEL_COLORS[rowLevel].solid}` } : undefined}
                    >
                      {rowIndex + 1}
                    </td>

                    <td className={cn("border-b border-zinc-100 px-3 py-2.5", tab === "issues" && "min-w-80 max-w-96")}>
                      {tab === "issues" ? (
                        <div className="space-y-3">
                          {rowWarnings.map((w, i) => <WarningItem key={`${w.type}-${i}`} warning={w} />)}
                        </div>
                      ) : allWarnings.length > 0 ? (
                        <span
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold"
                          style={{ backgroundColor: LEVEL_COLORS[rowLevel ?? "info"].tint, color: LEVEL_COLORS[rowLevel ?? "info"].text }}
                          title={allWarnings.map((w) => `${WARNING_CATALOG[w.type].label}: ${w.message}`).join("\n")}
                        >
                          <span className="size-1.5 rounded-full" style={{ backgroundColor: LEVEL_COLORS[rowLevel ?? "info"].solid }} />
                          {allWarnings.length} {allWarnings.length === 1 ? "issue" : "issues"}
                        </span>
                      ) : null}
                    </td>

                    {columns.map((column) => {
                      const value = row[column];
                      const cellWarnings = (tab === "issues" ? rowWarnings : allWarnings).filter(
                        (w) => w.columns.includes(column)
                      );
                      const cellLevel = worstLevel(cellWarnings);
                      return (
                        <td
                          key={column}
                          title={cellWarnings.map((w) => `${WARNING_CATALOG[w.type].label}: ${w.message}`).join("\n") || undefined}
                          className={cn("max-w-72 border-b border-zinc-100 px-3 py-2.5", cellLevel ? "font-medium text-ink" : "text-zinc-700")}
                          style={cellLevel ? cellHighlight(cellLevel) : undefined}
                        >
                          {isMissing(value) ? <span className="italic text-zinc-400">empty</span> : value}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 px-6 py-3 text-sm text-zinc-600">
        <span>
          {visibleRows.length === 0
            ? "0 rows"
            : `${((current - 1) * pageSize + 1).toLocaleString()}–${Math.min(current * pageSize, visibleRows.length).toLocaleString()} of ${visibleRows.length.toLocaleString()} rows`}
        </span>
        <div className="flex items-center gap-2">
          <select
            value={pageSize}
            onChange={(e) => { setPageSize(Number(e.target.value)); reset(); }}
            className="rounded-md border border-zinc-200 px-2 py-1"
          >
            {PAGE_SIZES.map((s) => <option key={s} value={s}>{s} / page</option>)}
          </select>
          <button
            type="button"
            disabled={current <= 1}
            onClick={() => setPage(current - 1)}
            className="rounded-md border border-zinc-200 p-1.5 hover:bg-zinc-50 disabled:opacity-40"
            aria-label="Previous page"
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="tabular-nums">{current} / {totalPages}</span>
          <button
            type="button"
            disabled={current >= totalPages}
            onClick={() => setPage(current + 1)}
            className="rounded-md border border-zinc-200 p-1.5 hover:bg-zinc-50 disabled:opacity-40"
            aria-label="Next page"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
