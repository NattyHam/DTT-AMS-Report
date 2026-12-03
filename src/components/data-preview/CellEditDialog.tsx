"use client";

import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from "react";
import { CheckCircle2, CopyCheck, PencilLine, RotateCcw, X } from "lucide-react";

import { buttonClass } from "@/components/ui/badge";
import { useWorkspace } from "@/components/workspace/workspace-context";
import { cn } from "@/lib/utils";
import { detectIssues } from "@/modules/data-quality/detect-issues";
import { similarFixes } from "@/modules/data-quality/fixes";
import { WARNING_CATALOG, type RowWarning } from "@/modules/data-quality/warnings";
import { ALLOWED_VALUES, COLUMNS } from "@/modules/domain/defect-domain";
import { isMissing } from "@/modules/profiling/missing-values";
import { profileDataset } from "@/modules/profiling/profile-dataset";

import { DismissControl, LevelTag } from "./warning-tag";

const FORMAT_HINTS: Record<string, string> = {
  [COLUMNS.creation]: "Format: D/M/YYYY H:MM, e.g. 16/7/2026 10:00",
  [COLUMNS.respond]: "Format: D/M/YYYY H:MM, e.g. 16/7/2026 11:30",
  [COLUMNS.assignment]: "Format: D/M/YYYY, e.g. 16/7/2026",
  [COLUMNS.resolutionDate]: "Format: D/M/YYYY, e.g. 17/7/2026",
};

const LONG_TEXT = new Set<string>([COLUMNS.description, COLUMNS.immediate, COLUMNS.longTerm]);

const INPUT = "w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-ink focus:border-brand-500 focus:outline-none";

function Value({ value }: { value: string | null | undefined }) {
  return isMissing(value) ? <span className="italic text-zinc-400">empty</span> : <span className="break-words">{value}</span>;
}

interface Props {
  rowIndex: number;
  column: string;
  onClose: () => void;
}

export default function CellEditDialog({ rowIndex, column, onClose }: Props) {
  const { rows, originalRows, rowSources, profile, issues, updateCell, updateCells, revertCell, dismissWarning } = useWorkspace();

  const row = rows[rowIndex];
  const current = row?.[column] ?? "";
  const original = originalRows[rowIndex]?.[column] ?? "";
  const [draft, setDraft] = useState(current);
  const deferred = useDeferredValue(draft);

  const warnings = useMemo(
    () => (issues.get(rowIndex)?.warnings ?? []).filter((w) => w.columns.includes(column)),
    [issues, rowIndex, column]
  );
  const allWarnings = useMemo(() => [...issues.values()].flatMap((r) => r.warnings), [issues]);

  // Re-run the rule and profile checks on the draft, so the user sees whether it fixes the problem.
  const preview = useMemo(() => {
    if (!profile || deferred === current) return null;
    const next = rows.slice();
    next[rowIndex] = { ...row, [column]: deferred };
    const after = detectIssues(next, profileDataset(next, profile.fileName), [], { sources: rowSources }).get(rowIndex)?.warnings ?? [];
    return after.filter((w) => w.columns.includes(column));
  }, [deferred, current, rows, row, rowIndex, column, profile, rowSources]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!row) return null;

  const save = () => {
    updateCell(rowIndex, column, draft);
    onClose();
  };

  const suggestions = [...new Set(warnings.map((w) => w.suggestion).filter((s): s is string => !!s))];
  const allowed = ALLOWED_VALUES[column];
  const listId = `allowed-${column.replace(/\W/g, "")}`;
  const ruleWarnings = warnings.filter((w) => !w.byAI);
  const fixed = preview ? ruleWarnings.filter((w) => !preview.some((p) => p.type === w.type)) : [];
  const added = preview ? preview.filter((p) => !ruleWarnings.some((w) => w.type === p.type)) : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Edit ${column}, row ${rowIndex + 1}`}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-5 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-7 items-center justify-center rounded-lg bg-brand-100 text-brand-700"><PencilLine className="size-4" /></span>
            <div>
              <h2 className="text-[15px] font-semibold text-ink">Fix {column}</h2>
              <p className="text-xs text-zinc-500">
                Row {rowIndex + 1}
                {row[COLUMNS.trackingId] ? ` · ${row[COLUMNS.trackingId]}` : ""}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-zinc-500 hover:bg-zinc-200"><X className="size-4" /></button>
        </header>

        <div className="space-y-5 overflow-y-auto p-5">
          {/* Row context */}
          {row[COLUMNS.description] !== undefined && column !== COLUMNS.description && (
            <div className="rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
              <span className="font-semibold text-zinc-700">{COLUMNS.description}: </span>
              <Value value={row[COLUMNS.description]} />
            </div>
          )}

          {/* Warnings */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              {warnings.length === 1 ? "Warning" : `Warnings (${warnings.length})`}
            </h3>
            {warnings.length === 0 && <p className="text-sm text-zinc-500">This cell has no warning any more.</p>}
            {warnings.map((w, i) => {
              const similar = w.columns[0] === column ? similarFixes(w, allWarnings, rows) : [];
              return (
                <WarningDetail key={`${w.type}-${i}`} warning={w} row={row} column={column}>
                  <div className="flex flex-wrap items-start gap-3 pt-1">
                    {similar.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          updateCells(
                            similar.map(({ rowIndex: r, column: c, value }) => ({ rowIndex: r, column: c, value })),
                            `Set ${column} to "${w.suggestion}" on ${similar.length} rows`
                          );
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-brand-200 bg-brand-50 px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-100"
                        title={`Rows ${similar.map((f) => f.rowIndex + 1).join(", ")}`}
                      >
                        <CopyCheck className="size-3.5" />
                        Use &quot;{w.suggestion}&quot; on all {similar.length} rows with this problem
                      </button>
                    )}
                    <DismissControl
                      onDismiss={(reason) => {
                        dismissWarning(w, reason);
                        if (warnings.length === 1) onClose();
                      }}
                    />
                  </div>
                </WarningDetail>
              );
            })}
          </section>

          {/* Values */}
          <section className="space-y-3">
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-lg border border-zinc-200 px-3 py-2">
                <p className="text-xs font-medium text-zinc-500">Original value (from file)</p>
                <p className="mt-0.5 text-ink"><Value value={original} /></p>
              </div>
              {current !== original && (
                <div className="rounded-lg border border-brand-200 bg-brand-50/50 px-3 py-2">
                  <p className="text-xs font-medium text-brand-700">Current value (edited)</p>
                  <p className="mt-0.5 text-ink"><Value value={current} /></p>
                </div>
              )}
            </div>

            <label className="block space-y-1">
              <span className="text-sm font-medium text-ink">New value</span>
              {LONG_TEXT.has(column) ? (
                <textarea
                  autoFocus
                  className={cn(INPUT, "min-h-24 resize-y leading-relaxed")}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.ctrlKey || e.metaKey) && save()}
                />
              ) : (
                <input
                  autoFocus
                  className={INPUT}
                  value={draft}
                  list={allowed ? listId : undefined}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && save()}
                />
              )}
              {allowed && (
                <datalist id={listId}>
                  {allowed.map((v) => <option key={v} value={v} />)}
                </datalist>
              )}
              {FORMAT_HINTS[column] && <span className="block text-xs text-zinc-500">{FORMAT_HINTS[column]}</span>}
            </label>

            {suggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600">
                Suggested:
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setDraft(s)}
                    className="rounded-md border border-brand-200 bg-brand-50 px-2 py-1 font-semibold text-brand-700 hover:bg-brand-100"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            {/* Live re-check of the draft */}
            {preview && (
              <div className="space-y-1.5 rounded-lg border border-zinc-200 px-3 py-2 text-xs">
                <p className="font-semibold text-zinc-700">After this change</p>
                {fixed.map((w) => (
                  <p key={`f-${w.type}`} className="flex items-center gap-1.5 text-emerald-700">
                    <CheckCircle2 className="size-3.5" /> {WARNING_CATALOG[w.type].label} is resolved
                  </p>
                ))}
                {preview.map((w, i) => (
                  <p key={`p-${w.type}-${i}`} className={cn(added.includes(w) ? "text-red-700" : "text-zinc-600")}>
                    {added.includes(w) ? "New: " : "Still: "}
                    <span className="font-semibold">{WARNING_CATALOG[w.type].label}</span> — {w.message}
                  </p>
                ))}
                {preview.length === 0 && fixed.length === 0 && <p className="text-zinc-600">No rule or format warning on this cell.</p>}
                {warnings.some((w) => w.byAI) && (
                  <p className="text-zinc-500">AI warnings are checked again when you re-run the AI review.</p>
                )}
              </div>
            )}
          </section>
        </div>

        <footer className="flex items-center justify-between gap-2 border-t border-zinc-200 bg-zinc-50 px-5 py-3">
          {current !== original ? (
            <button
              type="button"
              onClick={() => {
                revertCell(rowIndex, column);
                onClose();
              }}
              className={buttonClass.secondary}
              title={`Put back "${original || "(empty)"}" from the uploaded file. You can undo this.`}
            >
              <RotateCcw /> Revert to original
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={buttonClass.secondary}>Cancel</button>
            <button type="button" onClick={save} disabled={draft === current} className={buttonClass.primary}>Save change</button>
          </div>
        </footer>
      </div>
    </div>
  );
}

/** One warning: label, message, what the check means, and the other columns it compares against. */
function WarningDetail({ warning, row, column, children }: { warning: RowWarning; row: Record<string, string | null>; column: string; children?: ReactNode }) {
  const related = warning.columns.filter((c) => c !== column && c in row);
  return (
    <div className="space-y-1.5 rounded-lg border border-zinc-200 p-3">
      <LevelTag warning={warning} />
      <p className="text-sm text-ink">{warning.message}</p>
      <p className="text-xs text-zinc-500">{WARNING_CATALOG[warning.type].description}</p>
      {related.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 pt-1 text-xs">
          {related.map((c) => (
            <div key={c} className="contents">
              <dt className="text-zinc-500">{c}</dt>
              <dd className="text-ink"><Value value={row[c]} /></dd>
            </div>
          ))}
        </dl>
      )}
      {children}
    </div>
  );
}
