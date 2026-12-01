
import type { CSVRow } from "@/types/dataset";

// Each severity is kept as a distinct category.
// In particular, Sev 3 - High and Sev 3 - Medium are NOT merged.
export const SEVERITY_ORDER = [
  "Sev 1",
  "Sev 2",
  "Sev 3 - High",
  "Sev 3 - Medium",
  "Sev 4",
] as const;

export type SeverityCategory = (typeof SEVERITY_ORDER)[number];
export type SeverityFilter = "all" | SeverityCategory;

export interface SLAMetrics {
  totalIssues: number;
  withinSLA: number;
  beyondSLA: number;
  withinPercentage: number;
  beyondPercentage: number;
  compliancePercentage: number;
}

export interface SLASeverityBreakdown {
  severity: SeverityCategory;
  totalIssues: number;
  withinSLA: number;
  beyondSLA: number;
  withinPercentage: number;
  beyondPercentage: number;
  withinTotalPercentage: number;
  beyondTotalPercentage: number;
}

export interface SLAAnalysisResult {
  filteredMetrics: SLAMetrics;
  severityBreakdown: SLASeverityBreakdown[];
  availableSeverities: SeverityCategory[];
  excludedCRs: number;
}

export const normalizeStatus = (value: string | null | undefined) => {
  return (value ?? "")
    .replace(/\u00A0/g, " ")
    .trim()
    .toLowerCase()
    .replace(/^\d+_/, "") // Remove leading status code
    .replace(/[_-]+/g, " ") // Replace underscores and hyphens
    .replace(/\s+/g, " "); // Normalize spaces
};

export const isChangeRequest = (row: CSVRow): boolean => {
  const status = normalizeStatus(row["Status"]);

  return (
    status === "cr pending deployment" ||
    status === "cr pending develop"
  );
};

const getSeverity = (row: CSVRow): SeverityCategory | null => {
  const value = row["Severity"]?.trim();

  if (SEVERITY_ORDER.includes(value as SeverityCategory)) {
    return value as SeverityCategory;
  }

  return null;
};

const getSLAStatus = (row: CSVRow): "Within" | "Beyond" | null => {
  const value = row["SLA"]?.trim().toLowerCase();

  if (value === "within") return "Within";
  if (value === "beyond") return "Beyond";

  return null;
};

const calculateMetrics = (rows: CSVRow[]): SLAMetrics => {
  const withinSLA = rows.filter(
    (row) => getSLAStatus(row) === "Within"
  ).length;

  const beyondSLA = rows.filter(
    (row) => getSLAStatus(row) === "Beyond"
  ).length;

  const totalIssues = rows.length;

  const withinPercentage = totalIssues
    ? (withinSLA / totalIssues) * 100
    : 0;

  const beyondPercentage = totalIssues
    ? (beyondSLA / totalIssues) * 100
    : 0;

  return {
    totalIssues,
    withinSLA,
    beyondSLA,
    withinPercentage,
    beyondPercentage,
    compliancePercentage: withinPercentage,
  };
};

export function analyzeSLA(
  rows: CSVRow[],
  severityFilter: SeverityFilter = "all"
): SLAAnalysisResult {
  // Exclude Change Requests
  const eligibleRows = rows.filter((row) => !isChangeRequest(row));


  // Rows with recognized severity values
  const validSeverityRows = eligibleRows.filter(
    (row) => getSeverity(row) !== null
  );

  // Apply selected filter to summary metrics
  const filteredRows =
    severityFilter === "all"
      ? validSeverityRows
      : validSeverityRows.filter(
          (row) => getSeverity(row) === severityFilter
        );

  const filteredMetrics = calculateMetrics(filteredRows);

    // Always calculate every severity for the comparison chart,
    // regardless of the active filter.
    const totalEligibleIssues = eligibleRows.length;

    const severityBreakdown = SEVERITY_ORDER.map((severity) => {
    const severityRows = validSeverityRows.filter(
        (row) => getSeverity(row) === severity
    );

    const metrics = calculateMetrics(severityRows);

    return {
        severity,
        totalIssues: metrics.totalIssues,
        withinSLA: metrics.withinSLA,
        beyondSLA: metrics.beyondSLA,
        withinPercentage: metrics.withinPercentage,
        beyondPercentage: metrics.beyondPercentage,

        // Percentage compared with all non-CR rows
        withinTotalPercentage: totalEligibleIssues
        ? (metrics.withinSLA / totalEligibleIssues) * 100
        : 0,

        beyondTotalPercentage: totalEligibleIssues
        ? (metrics.beyondSLA / totalEligibleIssues) * 100
        : 0,
    };
    });

  const availableSeverities = SEVERITY_ORDER.filter((severity) =>
    validSeverityRows.some((row) => getSeverity(row) === severity)
  );

  return {
    filteredMetrics,
    severityBreakdown,
    availableSeverities,
    excludedCRs: rows.length - eligibleRows.length,
  };
}
