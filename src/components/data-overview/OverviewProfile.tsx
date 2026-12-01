"use client";

import { useMemo } from "react";
import { AlertTriangle, CheckCircle2, Copy, Percent, Rows3 } from "lucide-react";

import { PageGroup } from "@/components/ui/section";
import { StatTile } from "@/components/ui/stat-tile";
import { useWorkspace } from "@/components/workspace/workspace-context";

import AIContentCheckPanel from "./AIContentCheckPanel";
import ChecksSummary from "./ChecksSummary";
import ColumnProfile from "./ColumnProfile";
import MissingDataAnalysis from "./MissingDataAnalysis";

export default function DataOverview({ onOpenPreview }: { onOpenPreview: () => void }) {
  const { rows, profile, issues } = useWorkspace();

  const stats = useMemo(() => {
    let errorRows = 0;
    let warningRows = 0;
    issues.forEach((row) => {
      if (row.level === "error") errorRows += 1;
      else if (row.level === "warning") warningRows += 1;
    });
    return { errorRows, warningRows };
  }, [issues]);

  if (!profile) return null;

  const totalCells = profile.totalRows * profile.totalColumns;
  const completeness = totalCells ? ((totalCells - profile.totalMissingCells) / totalCells) * 100 : 0;
  const cleanRows = profile.totalRows - stats.errorRows - stats.warningRows;

  return (
    <div className="space-y-6">
      <PageGroup title="Summary" description="Size and overall health of the file">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatTile icon={<Rows3 />} label="Rows" value={profile.totalRows.toLocaleString()} hint={`${profile.totalColumns} columns`} />
        <StatTile icon={<Percent />} label="Completeness" value={`${completeness.toFixed(1)}%`} hint={`${profile.totalMissingCells.toLocaleString()} empty cells`} />
        <StatTile icon={<Copy />} label="Duplicate Rows" value={profile.totalDuplicateRows} tone={profile.totalDuplicateRows ? "warning" : "good"} hint="fully identical rows" />
        <StatTile icon={<AlertTriangle />} label="Rows with Problems" value={stats.errorRows + stats.warningRows} tone={stats.errorRows ? "bad" : stats.warningRows ? "warning" : "good"} hint={`${stats.errorRows} errors · ${stats.warningRows} warnings`} />
        <StatTile icon={<CheckCircle2 />} label="Clean Rows" value={`${((cleanRows / profile.totalRows) * 100).toFixed(0)}%`} tone="good" hint="no error or warning (info excluded)" />
      </div>

      </PageGroup>

      <PageGroup title="Content Review" description="AI check of what the rows say">
      <AIContentCheckPanel onOpenPreview={onOpenPreview} />
      </PageGroup>

      <PageGroup title="Rule Checks" description="Structure, allowed values and business rules">

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <ChecksSummary onOpenPreview={onOpenPreview} />
        <MissingDataAnalysis profile={profile} />
      </div>

      </PageGroup>

      <PageGroup title="Columns" description="What each column contains">
      <ColumnProfile profile={profile} rows={rows} />
      </PageGroup>
    </div>
  );
}
