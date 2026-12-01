
import type { CSVRow } from "@/types/dataset";

import {
  parseCreationDate,
} from "@/modules/dashboard/issue-trend/issue-trend-analysis";

import {
  SEVERITY_ORDER,
} from "@/modules/dashboard/sla/sla-analysis";

export interface DailyCategoryData {
  name: string;
  total: number;
}

export interface DailyIssueAnalysisResult {
  date: string;
  totalIssues: number;
  defectTypes: DailyCategoryData[];
  severityCounts: DailyCategoryData[];
}

export function analyzeDailyIssue(
  rows: CSVRow[],
  selectedDate: string
): DailyIssueAnalysisResult {
  const selectedRows = rows.filter(
    (row) =>
      parseCreationDate(row["Creation Date/Time"]) === selectedDate
  );

  const defectTypeMap = new Map<string, number>();
  const severityMap = new Map<string, number>();

  selectedRows.forEach((row) => {
    const defectType =
      String(row["Defect Type"] ?? "").trim() || "Unknown";

    const severity =
      String(row["Severity"] ?? "").trim() || "Unknown";

    defectTypeMap.set(
      defectType,
      (defectTypeMap.get(defectType) ?? 0) + 1
    );

    severityMap.set(
      severity,
      (severityMap.get(severity) ?? 0) + 1
    );
  });

  const defectTypes = Array.from(defectTypeMap.entries())
    .map(([name, total]) => ({ name, total }))
    .sort((a, b) => b.total - a.total);

  const severityCounts = [
    ...SEVERITY_ORDER.map((severity) => ({
      name: severity,
      total: severityMap.get(severity) ?? 0,
    })),
    ...Array.from(severityMap.entries())
      .filter(
        ([severity]) =>
          !SEVERITY_ORDER.includes(
            severity as (typeof SEVERITY_ORDER)[number]
          )
      )
      .map(([name, total]) => ({ name, total })),
  ].filter((item) => item.total > 0);

  return {
    date: selectedDate,
    totalIssues: selectedRows.length,
    defectTypes,
    severityCounts,
  };
}
