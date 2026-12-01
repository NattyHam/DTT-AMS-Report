
import type { CSVRow } from "@/types/dataset";

import {
  SEVERITY_ORDER,
  isChangeRequest,
  normalizeStatus,
  type SeverityCategory,
} from "@/modules/dashboard/sla/sla-analysis";

export interface SeverityStatusBreakdown {
  severity: SeverityCategory;
  total: number;
  closed: number;
  closedPercentage: number;
  carryForward: number;
  carryForwardPercentage: number;
}

export interface SeverityStatusAnalysisResult {
  breakdown: SeverityStatusBreakdown[];
  grandTotal: number;
  grandTotalClosed: number;
  grandTotalCarryForward: number;
  excludedCRs: number;
}

export function analyzeSeverityStatus(
  rows: CSVRow[]
): SeverityStatusAnalysisResult {
  // Exclude Change Requests
  const eligibleRows = rows.filter(
    (row) => !isChangeRequest(row)
  );

  // Keep only recognized severity categories
  const validRows = eligibleRows.filter((row) =>
    SEVERITY_ORDER.includes(
      row["Severity"]?.trim() as SeverityCategory
    )
  );

  const breakdown = SEVERITY_ORDER.map((severity) => {
    const severityRows = validRows.filter(
      (row) => row["Severity"]?.trim() === severity
    );

    const closed = severityRows.filter(
      (row) =>
        normalizeStatus(row["Carry Forward"]) === "closed"
    ).length;

    const carryForward = severityRows.filter(
      (row) =>
        normalizeStatus(row["Carry Forward"]) === "carry forward"
    ).length;

    return {
      severity,
      total: severityRows.length,
      closed,
      closedPercentage: 0,
      carryForward,
      carryForwardPercentage: 0,
    };
  });

  // Grand total includes all recognized severity categories
  const grandTotal = breakdown.reduce(
    (sum, item) => sum + item.total,
    0
  );

  const grandTotalClosed = breakdown.reduce(
    (sum, item) => sum + item.closed,
    0
  );

  const grandTotalCarryForward = breakdown.reduce(
    (sum, item) => sum + item.carryForward,
    0
  );

  // Percentages are calculated against the grand total
  const result = breakdown.map((item) => ({
    ...item,
    closedPercentage: grandTotal
      ? (item.closed / grandTotal) * 100
      : 0,
    carryForwardPercentage: grandTotal
      ? (item.carryForward / grandTotal) * 100
      : 0,
  }));

  return {
    breakdown: result,
    grandTotal,
    grandTotalClosed,
    grandTotalCarryForward,
    excludedCRs: rows.length - eligibleRows.length,
  };
}
