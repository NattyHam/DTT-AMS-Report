"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Download, History, Loader2, PencilLine, RotateCcw, Search, Sparkles, Undo2, Wand2, X } from "lucide-react";

import { buttonClass } from "@/components/ui/badge";
import { CARD } from "@/components/ui/section";
import { Tabs } from "@/components/ui/tabs";
import { useWorkspace } from "@/components/workspace/workspace-context";
import { LEVEL_COLORS, cellHighlight } from "@/components/ui/levels";
import { downloadCSV, editedFileName } from "@/lib/csv-export";
import { cn } from "@/lib/utils";
import { fixOf } from "@/modules/data-quality/fixes";
import { isMissing } from "@/modules/profiling/missing-values";
import {
  LEVEL_ORDER,
  WARNING_CATALOG,
  type RowWarning,
  type WarningLevel,
  type WarningType,
} from "@/modules/data-quality/warnings";

import BulkFixDialog from "./BulkFixDialog";
import CellEditDialog from "./CellEditDialog";
import DismissedList from "./DismissedList";
import { DismissControl, WarningItem } from "./warning-tag";

type PreviewTab = "all" | "issues" | "dismissed";
type LevelFilter = "all" | WarningLevel;
type CellRef = { rowIndex: number; column: string };

const PAGE_SIZES = [25, 50, 100];

const worstLevel = (warnings: RowWarning[]): WarningLevel | null =>
  warnings.length === 0
    ? null
    : warnings.reduce((a, b) => (LEVEL_ORDER[b.level] < LEVEL_ORDER[a.level] ? b : a)).level;

/** Plain text box that replaces a cell while it is edited. Enter or clicking away saves, Escape cancels. */
function InlineCellEditor({ value, onSave, onCancel }: { value: string; onSave: (v: string) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(value);
  const cancelled = useRef(false);
  return (
    <input
      autoFocus
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          cancelled.current = true;
          onCancel();
        }
      }}
      onBlur={() => !cancelled.current && onSave(draft)}
      className="w-full min-w-40 rounded border border-brand-500 bg-white px-1.5 py-0.5 text-sm text-ink outline-none ring-2 ring-brand-100"
    />
  );
}

export default function DataPreview() {
  const {
    rows, originalRows, profile, issues, check, updateCell, revertCell, discardEdits, undo, undoLabel, isCellEdited, editCount,
    restoredEdits, clearRestoredNotice, aiStaleRows, recheckEdited, dismissed, dismissWarning,
  } = useWorkspace();

  const [editMode, setEditMode] = useState(false);
  const [inlineCell, setInlineCell] = useState<CellRef | null>(null);
  const [dialogCell, setDialogCell] = useState<CellRef | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);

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

  /** Rows with at least one edited cell. */
  const editedRows = useMemo(
    () => new Set(rows.flatMap((row, i) => (row !== originalRows[i] ? [i] : []))),
    [rows, originalRows]
  );

  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    // In edit mode a row you fixed stays in the issues list, so it does not vanish under your cursor.
    const base =
      tab === "all"
        ? rows.map((_, i) => i)
        : [...new Set([...filteredWarnings.keys(), ...(editMode ? editedRows : [])])].sort((a, b) => a - b);

    return q
      ? base.filter((i) => columns.some((c) => (rows[i][c] ?? "").toLowerCase().includes(q)))
      : base;
  }, [tab, rows, filteredWarnings, query, columns, editMode, editedRows]);

  /** Warnings on the rows the filters show; "Apply suggestions" works on exactly these. */
  const visibleWarnings = useMemo(
    () => (tab === "dismissed" ? [] : visibleRows.flatMap((i) => filteredWarnings.get(i) ?? [])),
    [tab, visibleRows, filteredWarnings]
  );
  const fixableCount = useMemo(
    () => new Set(visibleWarnings.map((w) => fixOf(w, rows[w.rowIndex])).filter(Boolean).map((f) => `${f!.rowIndex}|${f!.column}`)).size,
    [visibleWarnings, rows]
  );
  const staleRows = useMemo(() => new Set(aiStaleRows), [aiStaleRows]);

  // Ctrl+Z / Cmd+Z undoes the last cell change while editing (text boxes keep their own undo).
  useEffect(() => {
    if (!editMode || dialogCell || bulkOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select")) return;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editMode, dialogCell, bulkOpen, undo]);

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
            { value: "dismissed", label: "Dismissed", count: dismissed.length },
          ]}
        />

        {restoredEdits && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-900 ring-1 ring-inset ring-sky-200">
            <History className="size-4" />
            <span>
              Restored {restoredEdits.count} unsaved {restoredEdits.count === 1 ? "edit" : "edits"} from{" "}
              {new Date(restoredEdits.savedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}.
              Edits stay in this browser until you discard them; use Save as copy to get the file.
            </span>
            <button type="button" onClick={clearRestoredNotice} className="ml-auto rounded p-0.5 hover:bg-sky-100" aria-label="Hide this notice">
              <X className="size-3.5" />
            </button>
          </div>
        )}

        {/* Edit bar */}
        <div
          className={cn(
            "flex flex-wrap items-center gap-3 rounded-lg px-3 py-2",
            editMode ? "bg-brand-50 ring-1 ring-inset ring-brand-200" : "bg-zinc-50"
          )}
        >
          <span className="text-xs text-zinc-600">
            {editMode
              ? "Click a cell to edit it. Highlighted cells open a fix window with their warnings. Ctrl+Z undoes. Edits are kept in this browser until you discard them."
              : "Turn on edit mode to correct values here, then save the result as a new CSV file."}
          </span>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            {aiStaleRows.length > 0 && (
              <button
                type="button"
                onClick={recheckEdited}
                disabled={check.status === "running"}
                className={cn(buttonClass.secondary, "border-zinc-800 text-ink")}
                title="The AI review of these rows ran on the text before your edits. Only these rows are sent."
              >
                {check.status === "running" ? <Loader2 className="animate-spin" /> : <Sparkles />}
                {check.status === "running" ? "AI checking..." : `Re-check ${aiStaleRows.length} edited ${aiStaleRows.length === 1 ? "row" : "rows"} with AI`}
              </button>
            )}
            {editMode && fixableCount > 0 && (
              <button
                type="button"
                onClick={() => setBulkOpen(true)}
                className={buttonClass.secondary}
                title="Use the suggested value for every warning shown with the current filters. You choose which checks first."
              >
                <Wand2 /> Apply suggestions ({fixableCount})
              </button>
            )}
            {editCount > 0 && (
              <span className="text-xs font-medium text-brand-700">
                {editCount} {editCount === 1 ? "cell" : "cells"} changed
              </span>
            )}
            {undoLabel && (
              <button type="button" onClick={undo} className={buttonClass.secondary} title={`Undo: ${undoLabel} (Ctrl+Z)`}>
                <Undo2 /> Undo
              </button>
            )}
            {editCount > 0 && (
              <>
                <button
                  type="button"
                  onClick={discardEdits}
                  className={buttonClass.secondary}
                  title="Put every cell back to the uploaded value. You can undo this."
                >
                  <RotateCcw /> Discard all
                </button>
                <button
                  type="button"
                  onClick={() => downloadCSV(rows, columns, editedFileName(profile.fileName))}
                  className={cn(buttonClass.secondary, "border-brand-300 text-brand-700 hover:bg-brand-50")}
                  title={`Download as ${editedFileName(profile.fileName)}; the uploaded file is not changed`}
                >
                  <Download /> Save as copy
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setEditMode((m) => !m);
                setInlineCell(null);
              }}
              className={cn(
                buttonClass.primary,
                "px-4 py-2 font-semibold shadow-sm",
                editMode && "bg-brand-700 ring-2 ring-brand-300 ring-offset-1 hover:bg-brand-800"
              )}
              aria-pressed={editMode}
            >
              {editMode ? <Check /> : <PencilLine />}
              {editMode ? "Done editing" : "Edit data"}
            </button>
          </div>
        </div>

        {tab !== "dismissed" && (<>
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
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-brand-500" /> edited
            {editMode && <span className="text-zinc-400">(click <RotateCcw className="inline size-3" /> on a cell to revert it)</span>}
          </span>
          <span className="text-zinc-400">
            {editMode ? "Click a cell to edit it." : "Hover a highlighted cell to see why."}
          </span>
        </div>
        </>)}
      </div>

      {/* Table */}
      {tab === "dismissed" ? (
        <DismissedList />
      ) : pageRows.length === 0 ? (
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
                        rowWarnings.length === 0 && editedRows.has(rowIndex) ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                            <Check className="size-3" /> No issues left after your edits
                          </span>
                        ) : (
                          <div className="space-y-3">
                            {rowWarnings.map((w, i) => (
                              <WarningItem
                                key={`${w.type}-${i}`}
                                warning={w}
                                actions={<DismissControl onDismiss={(reason) => dismissWarning(w, reason)} />}
                              />
                            ))}
                            {staleRows.has(rowIndex) && (
                              <p className="text-[11px] text-zinc-500">
                                <Sparkles className="mr-1 inline size-3" />
                                AI review is out of date for this row: it ran before your edit.
                              </p>
                            )}
                          </div>
                        )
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
                      const edited = isCellEdited(rowIndex, column);
                      const inline = inlineCell?.rowIndex === rowIndex && inlineCell.column === column;
                      const original = originalRows[rowIndex]?.[column];
                      const title = [
                        ...cellWarnings.map((w) => `${WARNING_CATALOG[w.type].label}: ${w.message}`),
                        ...(edited ? [`Edited. Original value: ${isMissing(original) ? "(empty)" : original}`] : []),
                      ].join("\n");

                      // Highlighted cells open the fix window; plain cells become a text box in place.
                      const open = () => {
                        if (!editMode || inline) return;
                        if (cellLevel) setDialogCell({ rowIndex, column });
                        else setInlineCell({ rowIndex, column });
                      };

                      return (
                        <td
                          key={column}
                          title={inline ? undefined : title || undefined}
                          onClick={open}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && e.target === e.currentTarget) open();
                          }}
                          tabIndex={editMode && !inline ? 0 : undefined}
                          className={cn(
                            "relative max-w-72 border-b border-zinc-100 px-3 py-2.5",
                            cellLevel ? "font-medium text-ink" : "text-zinc-700",
                            editMode && !inline && "cursor-pointer hover:outline hover:outline-1 hover:-outline-offset-1 hover:outline-brand-400 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500",
                            inline && "py-1.5",
                            edited && editMode && !inline && "pr-6"
                          )}
                          style={cellLevel ? cellHighlight(cellLevel) : undefined}
                        >
                          {inline ? (
                            <InlineCellEditor
                              value={value ?? ""}
                              onSave={(v) => {
                                updateCell(rowIndex, column, v);
                                setInlineCell(null);
                              }}
                              onCancel={() => setInlineCell(null)}
                            />
                          ) : isMissing(value) ? (
                            <span className="italic text-zinc-400">empty</span>
                          ) : (
                            value
                          )}
                          {edited && !inline && (editMode ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                revertCell(rowIndex, column);
                              }}
                              onKeyDown={(e) => e.stopPropagation()}
                              className="absolute right-0.5 top-0.5 flex size-4 items-center justify-center rounded-full bg-brand-500 text-white shadow-sm hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-brand-700"
                              title={`Revert to original: ${isMissing(original) ? "(empty)" : original}`}
                              aria-label={`Revert ${column} on row ${rowIndex + 1} to the original value`}
                            >
                              <RotateCcw className="size-2.5" />
                            </button>
                          ) : (
                            <span className="absolute right-1 top-1 size-1.5 rounded-full bg-brand-500" aria-label="edited" />
                          ))}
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

      {dialogCell && (
        <CellEditDialog
          key={`${dialogCell.rowIndex}|${dialogCell.column}`}
          rowIndex={dialogCell.rowIndex}
          column={dialogCell.column}
          onClose={() => setDialogCell(null)}
        />
      )}

      {bulkOpen && <BulkFixDialog warnings={visibleWarnings} onClose={() => setBulkOpen(false)} />}

      {/* Pagination */}
      {tab !== "dismissed" && (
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
      )}
    </section>
  );
}
