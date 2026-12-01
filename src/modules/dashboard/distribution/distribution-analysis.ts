
import type { CSVRow } from "@/types/dataset";
import {
  SEVERITY_ORDER,
  isChangeRequest,
  normalizeStatus,
} from "@/modules/dashboard/sla/sla-analysis";

export interface DistributionItem {
  name: string;
  count: number;
  percentage: number;
}

export interface DistributionAnalysisResult {
  totalIssues: number;
  severityDistribution: DistributionItem[];
  slaDistribution: DistributionItem[];
  statusDistribution: DistributionItem[];
  companyDistribution: DistributionItem[];
  excludedCRs: number;
}

function calculatePercentage(
  count: number,
  total: number
): number {
  return total > 0 ? (count / total) * 100 : 0;
}

function formatStatusLabel(status: string): string {
  return status
    .split(" ")
    .map((word) =>
      word.length > 0
        ? word.charAt(0).toUpperCase() + word.slice(1)
        : word
    )
    .join(" ");
}

export function analyzeDistributions(
  rows: CSVRow[]
): DistributionAnalysisResult {
  // Exclude Change Requests
  const eligibleRows = rows.filter(
    (row) => !isChangeRequest(row)
  );

  const totalIssues = eligibleRows.length;

  // Severity Distribution
  const severityCounts = new Map<string, number>();

  SEVERITY_ORDER.forEach((severity) => {
    severityCounts.set(severity, 0);
  });

  eligibleRows.forEach((row) => {
    const severity = row["Severity"]?.trim();

    if (severity && severityCounts.has(severity)) {
      severityCounts.set(
        severity,
        (severityCounts.get(severity) ?? 0) + 1
      );
    }
  });

  const severityDistribution = SEVERITY_ORDER
    .map((severity) => {
      const count = severityCounts.get(severity) ?? 0;

      return {
        name: severity,
        count,
        percentage: calculatePercentage(count, totalIssues),
      };
    })
    .filter((item) => item.count > 0);

  // SLA Distribution
  let withinCount = 0;
  let beyondCount = 0;

  eligibleRows.forEach((row) => {
    const sla = normalizeStatus(row["SLA"]);

    if (sla === "within") withinCount += 1;
    else if (sla === "beyond") beyondCount += 1;
  });

  const slaDistribution = [
    {
      name: "Within",
      count: withinCount,
      percentage: calculatePercentage(withinCount, totalIssues),
    },
    {
      name: "Beyond",
      count: beyondCount,
      percentage: calculatePercentage(beyondCount, totalIssues),
    },
  ].filter((item) => item.count > 0);

  // Status Distribution
  const statusCounts = new Map<string, number>();

  eligibleRows.forEach((row) => {
    const normalizedStatus = normalizeStatus(row["Status"]);

    if (!normalizedStatus) return;

    statusCounts.set(
      normalizedStatus,
      (statusCounts.get(normalizedStatus) ?? 0) + 1
    );
  });

  const statusDistribution = Array.from(statusCounts.entries())
    .map(([status, count]) => ({
      name: formatStatusLabel(status),
      count,
      percentage: calculatePercentage(count, totalIssues),
    }))
    .sort((a, b) => b.count - a.count);

  // Company Distribution
  const companyCounts = new Map<string, number>();

  eligibleRows.forEach((row) => {
    const company = row["Company"]?.trim() || "Unknown Company";

    companyCounts.set(
      company,
      (companyCounts.get(company) ?? 0) + 1
    );
  });

  const companyDistribution = Array.from(companyCounts.entries())
    .map(([name, count]) => ({
      name,
      count,
      percentage: calculatePercentage(count, totalIssues),
    }))
    .sort((a, b) => b.count - a.count);

  return {
    totalIssues,
    severityDistribution,
    slaDistribution,
    statusDistribution,
    companyDistribution,
    excludedCRs: rows.length - eligibleRows.length,
  };
}
