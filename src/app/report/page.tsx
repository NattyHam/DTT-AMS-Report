"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Printer, X } from "lucide-react";

import ReportDocument, { type ReportData } from "@/components/report/ReportDocument";
import { buttonClass } from "@/components/ui/badge";
import { loadReportPayload, type ReportPayload } from "@/lib/report-store";
import { canContentCheck, contentCheckWarnings, toContentCheckItem } from "@/modules/ai/content-check";
import { describePeriod } from "@/modules/dashboard/period/period-analysis";
import { detectIssues } from "@/modules/data-quality/detect-issues";
import { analyzeRecurrence } from "@/modules/insights/recurrence";
import { profileDataset } from "@/modules/profiling/profile-dataset";

/** Standalone report tab: rebuilt from the payload the app saved in IndexedDB. */
export default function ReportPage() {
  const [payload, setPayload] = useState<ReportPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [overflow, setOverflow] = useState<number[]>([]);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id");
    const load = id
      ? loadReportPayload(id)
      : Promise.reject(new Error("No report id in the address. Open the report from the app's Export PDF button."));
    load
      .then((p) => (p ? setPayload(p) : setError("This report is no longer available. Export it again from the app.")))
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the report."));
  }, []);

  const data: ReportData | null = useMemo(() => {
    if (!payload) return null;
    const rows = payload.config.statusView === "reported" && payload.reportedRows ? payload.reportedRows : payload.rows;
    const rowItems = rows.map(toContentCheckItem);
    const checkResults = new Map(Object.entries(payload.checkResults));
    const aiWarnings = rowItems.flatMap((item, i) => {
      const result = checkResults.get(item.id);
      return result ? contentCheckWarnings(i, item, result) : [];
    });
    const unique = new Set(rowItems.filter(canContentCheck).map((i) => i.id));
    return {
      rows,
      fileName: payload.fileName,
      config: payload.config,
      meta: payload.meta,
      insights: payload.insights,
      rowItems,
      checkResults,
      issues: payload.quality
        ? new Map(payload.quality.issues.map((r) => [r.rowIndex, r]))
        : detectIssues(rows, profileDataset(rows, payload.fileName), aiWarnings),
      qualityRowCount: payload.quality?.rowCount ?? rows.length,
      recurrence: analyzeRecurrence(rows),
      reviewed: { checked: [...unique].filter((id) => checkResults.has(id)).length, total: unique.size },
    };
  }, [payload]);

  // The browser uses the page title as the PDF file name.
  useEffect(() => {
    if (!payload) return;
    const scope = payload.config.scope === "company" ? payload.config.company : payload.config.scope === "all" ? "All Companies" : "Overall";
    document.title = `${payload.meta.title || "Defect Report"} - ${describePeriod(payload.config.period)} - ${scope}`.replace(/[\\/:*?"<>|]+/g, "-");
  }, [payload]);

  // Warn about any page whose content does not fit on the sheet.
  useEffect(() => {
    if (!data) return;
    const timer = setTimeout(() => {
      const cut: number[] = [];
      document.querySelectorAll<HTMLElement>(".report-page").forEach((page) => {
        const body = page.querySelector<HTMLElement>(".report-page-body");
        if (body && body.scrollHeight > body.clientHeight + 2) cut.push(Number(page.dataset.page));
      });
      setOverflow(cut);
    }, 1200);
    return () => clearTimeout(timer);
  }, [data]);

  if (error) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas p-6">
        <p className="max-w-md rounded-xl border border-zinc-300 bg-white p-6 text-sm text-zinc-700">{error}</p>
      </main>
    );
  }

  if (!data || !payload) {
    return <main className="flex min-h-screen items-center justify-center bg-canvas text-sm text-zinc-500">Preparing report…</main>;
  }

  const generated = new Date(payload.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="report-shell min-h-screen bg-zinc-300/70 pb-10">
      <div className="no-print sticky top-0 z-20 mb-6 flex flex-wrap items-center gap-3 border-b border-zinc-300 bg-white px-6 py-3 shadow-sm">
        <div className="text-sm">
          <span className="font-semibold text-ink">Report Preview</span>
          <span className="text-zinc-500"> · {describePeriod(payload.config.period)} · A4, one sheet per page</span>
        </div>
        {overflow.length > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#fff5df] px-2 py-1 text-xs font-medium text-[#8a5a00]">
            <AlertTriangle className="size-3.5" /> Content cut off on page {overflow.join(", ")}
          </span>
        )}
        <span className="ml-auto hidden text-xs text-zinc-500 lg:block">
          In the print dialog choose “Save as PDF”, paper A4, margins “None” or “Default”, and turn on “Background graphics”.
        </span>
        <button type="button" onClick={() => window.close()} className={buttonClass.secondary}>
          <X /> Close
        </button>
        <button type="button" onClick={() => window.print()} className={buttonClass.primary}>
          <Printer /> Save as PDF
        </button>
      </div>

      <ReportDocument data={data} generated={generated} />
    </div>
  );
}
