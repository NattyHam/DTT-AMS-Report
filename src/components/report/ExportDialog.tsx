"use client";

import { useMemo, useState, type ReactNode } from "react";
import { FileDown, X } from "lucide-react";

import { buttonClass } from "@/components/ui/badge";
import { useWorkspace, type ReportMeta } from "@/components/workspace/workspace-context";
import { cn } from "@/lib/utils";
import { filterByPeriod, listMonths, type Period } from "@/modules/dashboard/period/period-analysis";
import { companiesIn, defaultPeriod } from "@/modules/dashboard/stats-scope";
import type { StatusView } from "@/modules/data-quality/carry-over";

import type { ReportConfig, ReportScope } from "./report-types";

const INPUT = "w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-ink focus:border-brand-500 focus:outline-none";

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="block text-xs text-zinc-500">{hint}</span>}
    </label>
  );
}

export default function ExportDialog({ onClose, onOpen }: { onClose: () => void; onOpen: (config: ReportConfig, meta: ReportMeta) => void }) {
  const { statRows: rows, reportedRows, insights, check, reportMeta, setReportMeta } = useWorkspace();
  const hasCarryOver = rows !== reportedRows;
  const [viewChoice, setViewChoice] = useState<StatusView | null>(null);

  const months = useMemo(() => listMonths(rows), [rows]);
  const [period, setPeriod] = useState<Period>(() => defaultPeriod(months));
  const companies = useMemo(() => companiesIn(filterByPeriod(rows, period)), [rows, period]);

  const [scope, setScope] = useState<ReportScope>("overall");
  const [company, setCompany] = useState<string>(companies[0]?.[0] ?? "");
  const [sections, setSections] = useState({ statistics: true, tables: true, monthly: months.length > 1, insights: true, dataQuality: true });
  const [meta, setMeta] = useState(reportMeta);

  const toggle = (key: keyof typeof sections) => setSections((s) => ({ ...s, [key]: !s[key] }));
  const periodValue = period.kind === "month" ? period.month : "all";
  // Same default as the dashboard: one month as its report recorded it, all months with the latest status.
  const statusView: StatusView = viewChoice ?? (period.kind === "month" ? "reported" : "latest");

  const open = () => {
    setReportMeta(meta);
    onOpen({ period, scope, company: scope === "company" ? company : null, sections, statusView: hasCarryOver ? statusView : "latest" }, meta);
  };

  const SCOPES: { value: ReportScope; label: string; hint: string }[] = [
    { value: "overall", label: "Overall", hint: "All companies together" },
    { value: "company", label: "One Company", hint: "Only the company you pick, benchmarked against all" },
    { value: "all", label: "Overall + Every Company", hint: `Overall pages, then a section per company (${companies.length})` },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Export PDF report">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-5 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-7 items-center justify-center rounded-lg bg-brand-100 text-brand-700"><FileDown className="size-4" /></span>
            <div>
              <h2 className="text-[15px] font-semibold text-ink">Export PDF Report</h2>
              <p className="text-xs text-zinc-500">Choose what goes into the report, then save it as PDF from the preview.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-zinc-500 hover:bg-zinc-200"><X className="size-4" /></button>
        </header>

        <div className="space-y-5 overflow-y-auto p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Report Title">
              <input className={INPUT} value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} />
            </Field>
            <Field label="Prepared By">
              <input className={INPUT} value={meta.preparedBy} placeholder="Name / team" onChange={(e) => setMeta({ ...meta, preparedBy: e.target.value })} />
            </Field>
          </div>

          <Field label="Commentary" hint="Shown at the top of the report as the author's summary. Saved with this data.">
            <textarea
              className={cn(INPUT, "min-h-28 resize-y leading-relaxed")}
              value={meta.notes}
              placeholder="e.g. Volume rose 15% because of the source-system feed failures; the vendor fix is scheduled for next month."
              onChange={(e) => setMeta({ ...meta, notes: e.target.value })}
            />
          </Field>

          <Field label="Period">
            <select
              className={INPUT}
              value={periodValue}
              onChange={(e) => setPeriod(e.target.value === "all" ? { kind: "all" } : { kind: "month", month: e.target.value })}
            >
              <option value="all">All months</option>
              {months.map((m) => <option key={m.key} value={m.key}>{m.label} ({m.count} rows)</option>)}
            </select>
          </Field>

          {hasCarryOver && (
            <Field
              label="Defects carried over between monthly files"
              hint={
                statusView === "reported"
                  ? "Each defect with the status its creation month's report had: a past month prints the same numbers as the report sent then."
                  : "Each defect with its status in the newest file: how every defect ended up."
              }
            >
              <select className={INPUT} value={statusView} onChange={(e) => setViewChoice(e.target.value as StatusView)}>
                <option value="reported">{period.kind === "month" ? "As in that month's report" : "As each month's report recorded"}</option>
                <option value="latest">Latest status</option>
              </select>
            </Field>
          )}

          <div className="space-y-2">
            <span className="text-sm font-medium text-ink">Scope</span>
            <div className="grid gap-2 sm:grid-cols-3">
              {SCOPES.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setScope(s.value)}
                  className={cn(
                    "rounded-lg border px-3 py-2 text-left transition-colors",
                    scope === s.value ? "border-brand-500 bg-brand-50 ring-1 ring-brand-500" : "border-zinc-300 hover:bg-zinc-50"
                  )}
                >
                  <span className="block text-sm font-semibold text-ink">{s.label}</span>
                  <span className="block text-xs text-zinc-500">{s.hint}</span>
                </button>
              ))}
            </div>
            {scope === "company" && (
              <select className={INPUT} value={company} onChange={(e) => setCompany(e.target.value)}>
                {companies.map(([name, count]) => <option key={name} value={name}>{name} ({count} rows)</option>)}
              </select>
            )}
          </div>

          <div className="space-y-2">
            <span className="text-sm font-medium text-ink">Sections</span>
            {[
              { key: "statistics" as const, label: "Statistics Charts", hint: "Every dashboard chart, including each filter view (closed vs carry forward by company, severity and type)" },
              { key: "tables" as const, label: "Statistic Tables", hint: "SLA, severity status, company status, company × severity and defect type tables" },
              { key: "monthly" as const, label: "Monthly Comparison", hint: months.length > 1 ? "Issues per month and month-over-month KPIs" : "Needs data from at least two months", disabled: months.length < 2 },
              {
                key: "insights" as const,
                label: "AI Insights",
                hint: insights.data
                  ? "Recurring defects with AI analysis, root causes, lessons learned"
                  : `No AI insights generated yet: only recurrence statistics${check.checked ? "" : " (root causes need the AI review)"} will be included`,
              },
              { key: "dataQuality" as const, label: "Appendix: Data Quality", hint: "Rows flagged by each check" },
            ].map((s) => (
              <label key={s.key} className={cn("flex items-start gap-3 rounded-lg border border-zinc-200 px-3 py-2", s.disabled && "opacity-50")}>
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 accent-[#22774b]"
                  checked={sections[s.key] && !s.disabled}
                  disabled={s.disabled}
                  onChange={() => toggle(s.key)}
                />
                <span>
                  <span className="block text-sm font-medium text-ink">{s.label}</span>
                  <span className="block text-xs text-zinc-500">{s.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-5 py-3">
          <button type="button" onClick={onClose} className={buttonClass.secondary}>Cancel</button>
          <button type="button" onClick={open} disabled={scope === "company" && !company} className={buttonClass.primary}>
            <FileDown /> Open Report in New Tab
          </button>
        </footer>
      </div>
    </div>
  );
}
