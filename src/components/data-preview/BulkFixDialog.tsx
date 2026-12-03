"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, Sparkles, Wand2, X } from "lucide-react";

import { buttonClass } from "@/components/ui/badge";
import { useWorkspace } from "@/components/workspace/workspace-context";
import { detectIssues } from "@/modules/data-quality/detect-issues";
import { planFixes } from "@/modules/data-quality/fixes";
import { WARNING_CATALOG, type RowWarning } from "@/modules/data-quality/warnings";
import { profileDataset } from "@/modules/profiling/profile-dataset";

const EXAMPLES = 3;

const show = (v: string) => (v.trim() === "" ? "(empty)" : v);

/**
 * Applies the suggested value of many warnings at once (one undo step).
 * Works on the warnings the Data Preview currently shows, so filter first to narrow it down.
 */
export default function BulkFixDialog({ warnings, onClose }: { warnings: RowWarning[]; onClose: () => void }) {
  const { rows, rowSources, profile, updateCells } = useWorkspace();

  const plan = useMemo(() => planFixes(warnings, rows), [warnings, rows]);
  // Rule suggestions are mechanical; AI ones need a look, so they start unticked.
  const [selected, setSelected] = useState(() => new Set(plan.groups.filter((g) => !g.byAI).map((g) => g.key)));

  const changes = useMemo(
    () =>
      plan.groups
        .filter((g) => selected.has(g.key))
        .flatMap((g) => g.fixes.map(({ rowIndex, column, value }) => ({ rowIndex, column, value }))),
    [plan, selected]
  );

  // Re-check the result before applying: a correct-looking fix can reveal another problem.
  const deferredChanges = useDeferredValue(changes);
  const newProblems = useMemo(() => {
    if (!profile || deferredChanges.length === 0) return [];
    const next = rows.slice();
    deferredChanges.forEach(({ rowIndex, column, value }) => (next[rowIndex] = { ...next[rowIndex], [column]: value }));
    const touched = new Set(deferredChanges.map((c) => c.rowIndex));
    const key = (w: RowWarning) => `${w.rowIndex}|${w.type}|${w.columns.join(",")}`;
    const before = new Set(
      [...detectIssues(rows, profile, [], { sources: rowSources }).values()].flatMap((r) => r.warnings).filter((w) => touched.has(w.rowIndex)).map(key)
    );
    return [...detectIssues(next, profileDataset(next, profile.fileName), [], { sources: rowSources }).values()]
      .flatMap((r) => r.warnings)
      .filter((w) => touched.has(w.rowIndex) && w.level !== "info" && !before.has(key(w)));
  }, [deferredChanges, rows, profile, rowSources]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const toggle = (key: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const apply = () => {
    updateCells(changes, `Apply ${changes.length} suggested ${changes.length === 1 ? "value" : "values"}`);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Apply suggested values"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-5 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-7 items-center justify-center rounded-lg bg-brand-100 text-brand-700"><Wand2 className="size-4" /></span>
            <div>
              <h2 className="text-[15px] font-semibold text-ink">Apply suggested values</h2>
              <p className="text-xs text-zinc-500">For the rows and warnings shown with the current filters. You can undo this in one step.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-zinc-500 hover:bg-zinc-200"><X className="size-4" /></button>
        </header>

        <div className="space-y-3 overflow-y-auto p-5">
          {plan.groups.length === 0 && <p className="text-sm text-zinc-500">No warning shown here has a suggested value.</p>}

          {plan.groups.map((g) => (
            <label
              key={g.key}
              className={`block cursor-pointer rounded-lg border p-3 ${selected.has(g.key) ? "border-brand-300 bg-brand-50/40" : "border-zinc-200"}`}
            >
              <div className="flex items-start gap-3">
                <input type="checkbox" checked={selected.has(g.key)} onChange={() => toggle(g.key)} className="mt-1 size-4 accent-brand-600" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                    {g.label}
                    <span className="font-normal text-zinc-500">· {g.column}</span>
                    {g.byAI && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-ink px-1.5 py-px text-[10px] font-semibold text-white">
                        <Sparkles className="size-2.5" /> AI suggestion, check before applying
                      </span>
                    )}
                    <span className="ml-auto text-xs font-semibold tabular-nums text-brand-700">
                      {g.fixes.length} {g.fixes.length === 1 ? "cell" : "cells"}
                    </span>
                  </p>
                  <ul className="space-y-0.5 text-xs text-zinc-600">
                    {g.fixes.slice(0, EXAMPLES).map((f) => (
                      <li key={`${f.rowIndex}`} className="flex flex-wrap items-center gap-1.5">
                        <span className="tabular-nums text-zinc-400">Row {f.rowIndex + 1}</span>
                        <span className="rounded bg-zinc-100 px-1 line-through decoration-zinc-400">{show(f.from)}</span>
                        <ArrowRight className="size-3 text-zinc-400" />
                        <span className="rounded bg-brand-100 px-1 font-medium text-brand-800">{f.value}</span>
                      </li>
                    ))}
                    {g.fixes.length > EXAMPLES && <li className="text-zinc-400">and {g.fixes.length - EXAMPLES} more</li>}
                  </ul>
                </div>
              </div>
            </label>
          ))}

          {plan.conflicts.length > 0 && (
            <p className="rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
              {plan.conflicts.length} {plan.conflicts.length === 1 ? "cell has" : "cells have"} two different suggestions and{" "}
              {plan.conflicts.length === 1 ? "is" : "are"} left out: rows{" "}
              {plan.conflicts.slice(0, 8).map((c) => c.rowIndex + 1).join(", ")}
              {plan.conflicts.length > 8 ? "…" : ""}. Fix them one by one.
            </p>
          )}

          {newProblems.length > 0 && (
            <div className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <p className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="size-3.5" /> These changes reveal {newProblems.length} new {newProblems.length === 1 ? "problem" : "problems"}
              </p>
              {newProblems.slice(0, 6).map((w, i) => (
                <p key={i}>
                  Row {w.rowIndex + 1}: <span className="font-semibold">{WARNING_CATALOG[w.type].label}</span> — {w.message}
                </p>
              ))}
              {newProblems.length > 6 && <p>and {newProblems.length - 6} more</p>}
              <p className="text-amber-800">You can still apply them; the new warnings show up in the table.</p>
            </div>
          )}
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-5 py-3">
          <button type="button" onClick={onClose} className={buttonClass.secondary}>Cancel</button>
          <button type="button" onClick={apply} disabled={changes.length === 0} className={buttonClass.primary}>
            Apply {changes.length} {changes.length === 1 ? "change" : "changes"}
          </button>
        </footer>
      </div>
    </div>
  );
}
