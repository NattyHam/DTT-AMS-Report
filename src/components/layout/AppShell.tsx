"use client";

import { useState, type ReactNode } from "react";
import {
  BarChart3,
  Database,
  FileSpreadsheet,
  ListChecks,
  Sparkles,
  Table2,
  FileDown,
} from "lucide-react";

import CSVUploader from "@/components/upload/CSVUploader";
import LoadedFiles from "@/components/layout/LoadedFiles";
import { useWorkspace, type ReportMeta } from "@/components/workspace/workspace-context";
import { cn } from "@/lib/utils";

import DataOverview from "@/components/data-overview/OverviewProfile";
import DataPreview from "@/components/data-preview/DataPreview";
import Dashboard from "@/components/dashboard/Dashboard";
import InsightsPage from "@/components/insights/InsightsPage";
import ExportDialog from "@/components/report/ExportDialog";
import type { ReportConfig } from "@/components/report/report-types";
import { saveReportPayload } from "@/lib/report-store";
import { buttonClass } from "@/components/ui/badge";

export type PageId = "data-overview" | "data-preview" | "dashboard-stats" | "dashboard-insights";

const NAV: { group: string; icon: ReactNode; items: { id: PageId; label: string; icon: ReactNode }[] }[] = [
  {
    group: "Data",
    icon: <Database className="size-4" />,
    items: [
      { id: "data-overview", label: "Quality & Profile", icon: <ListChecks className="size-4" /> },
      { id: "data-preview", label: "Data Preview", icon: <Table2 className="size-4" /> },
    ],
  },
  {
    group: "Dashboard",
    icon: <BarChart3 className="size-4" />,
    items: [
      { id: "dashboard-stats", label: "Statistics", icon: <BarChart3 className="size-4" /> },
      { id: "dashboard-insights", label: "AI Insights", icon: <Sparkles className="size-4" /> },
    ],
  },
];

const TITLES: Record<PageId, { title: string; description: string }> = {
  "data-overview": {
    title: "Data Quality & Profile",
    description: "How complete and consistent the uploaded report is, with an AI review of the content.",
  },
  "data-preview": {
    title: "Data Preview",
    description: "Every row, with problem cells highlighted. Filter to the rows that need fixing.",
  },
  "dashboard-stats": {
    title: "Statistics",
    description: "Issue volumes, SLA performance and status breakdowns.",
  },
  "dashboard-insights": {
    title: "AI Insights",
    description: "Recurring defects, their causes, and the actions still missing.",
  },
};

export default function AppShell() {
  const { rows, statRows, reportedRows, rowSources, profile, loadDataset, issues, rowItems, checkResults, insights } = useWorkspace();

  /** Saves everything the report needs, then shows it in its own tab. */
  const openReport = async (config: ReportConfig, meta: ReportMeta) => {
    // Open the tab inside the click so pop-up blockers allow it; point it at the report once saved.
    const tab = window.open("about:blank", "_blank");
    try {
      const ids = new Set(rowItems.map((i) => i.id));
      const id = await saveReportPayload({
        createdAt: new Date().toISOString(),
        fileName: profile?.fileName ?? "",
        rows: statRows,
        reportedRows: reportedRows !== statRows ? reportedRows : undefined,
        quality: { issues: [...issues.values()], rowCount: rows.length },
        config,
        meta,
        insights: insights.data,
        checkResults: Object.fromEntries([...checkResults].filter(([k]) => ids.has(k))),
      });
      const url = `/report?id=${encodeURIComponent(id)}`;
      if (tab) tab.location.replace(url);
      else window.open(url, "_blank");
      setExportOpen(false);
      setExportError(null);
    } catch (e) {
      tab?.close();
      setExportError(e instanceof Error ? e.message : "Could not prepare the report.");
    }
  };
  const [page, setPage] = useState<PageId>("data-overview");
  const [exportOpen, setExportOpen] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const issueRows = [...issues.values()].filter((r) => r.level !== "info").length;

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      {/* Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col bg-brand-800 text-brand-100 md:flex">
        <div className="flex items-center gap-2 px-5 py-5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-white text-brand-700">
            <FileSpreadsheet className="size-4" />
          </div>
          <div>
            <p className="text-sm font-semibold leading-tight text-white">AMS Report</p>
            <p className="text-xs text-brand-200">Monthly Analysis</p>
          </div>
        </div>

        <nav className="flex-1 space-y-6 px-3 py-2" aria-label="Main navigation">
          {NAV.map((group) => (
            <div key={group.group}>
              <p className="mb-1 flex items-center gap-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-brand-300">
                {group.group}
              </p>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={!profile}
                  onClick={() => setPage(item.id)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                    page === item.id && profile
                      ? "bg-white/15 text-white shadow-[inset_3px_0_0] shadow-brand-300"
                      : "text-brand-100/80 hover:bg-white/10 hover:text-white"
                  )}
                >
                  {item.icon}
                  <span className="flex-1">{item.label}</span>
                  {item.id === "data-preview" && profile && issueRows > 0 && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 text-xs tabular-nums",
                        page === item.id ? "bg-amber-400 text-ink" : "bg-amber-400/20 text-amber-300"
                      )}
                    >
                      {issueRows}
                    </span>
                  )}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <p className="px-5 py-4 text-[11px] leading-relaxed text-brand-200/70">
          Data stays in your browser; only the AI features send text to the AI provider.
        </p>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        {profile && (
          <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-white/90 px-6 py-2.5 backdrop-blur md:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <LoadedFiles />
              <span className="text-sm text-zinc-500">
                {rows.length.toLocaleString()} rows · {profile.totalColumns} columns
                {rows.length > statRows.length && (
                  <span title="The same defect (Tracking ID and creation time) is in more than one monthly file. Statistics count it once, from the latest report; Data Preview shows every row.">
                    {" "}· {(rows.length - statRows.length).toLocaleString()} carried over, counted once
                  </span>
                )}
              </span>
            </div>

            {/* Mobile navigation */}
            <select
              className="rounded-lg border border-zinc-200 px-2 py-1.5 text-sm md:hidden"
              value={page}
              onChange={(e) => setPage(e.target.value as PageId)}
            >
              {NAV.flatMap((g) => g.items).map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setExportOpen(true)} className={buttonClass.primary}>
                <FileDown /> Export PDF
              </button>
              {exportError && <span className="max-w-56 truncate text-xs text-red-800" title={exportError}>{exportError}</span>}
              <CSVUploader variant="append" onDataLoaded={loadDataset} current={{ rows, fileName: profile.fileName, sources: rowSources }} />
              <CSVUploader variant="replace" onDataLoaded={loadDataset} />
            </div>
          </header>
        )}

        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 px-6 py-6 md:px-8">
          {!profile ? (
            <div className="mx-auto max-w-2xl space-y-6 pt-10">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">AMS Monthly Defect Report</h1>
                <p className="mt-2 text-zinc-500">
                  Upload the defect log to check its quality, review problem rows, and get
                  statistics and AI insights on recurring defects.
                </p>
              </div>
              <CSVUploader onDataLoaded={loadDataset} />
            </div>
          ) : (
            <>
              <div>
                <h1 className="text-xl font-semibold tracking-tight">{TITLES[page].title}</h1>
                <p className="mt-0.5 text-sm text-zinc-500">{TITLES[page].description}</p>
              </div>

              {page === "data-overview" && <DataOverview onOpenPreview={() => setPage("data-preview")} />}
              {page === "data-preview" && <DataPreview />}
              {page === "dashboard-stats" && <Dashboard latestRows={statRows} reportedRows={reportedRows} />}
              {page === "dashboard-insights" && <InsightsPage onOpenDataCheck={() => setPage("data-overview")} />}
            </>
          )}
        </main>
      </div>
      {exportOpen && (
        <ExportDialog
          onClose={() => setExportOpen(false)}
          onOpen={(config, meta) => openReport(config, meta)}
        />
      )}
    </div>
  );
}
