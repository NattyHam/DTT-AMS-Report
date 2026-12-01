
import type { CSVRow } from "@/types/dataset";

import {
  SEVERITY_ORDER,
  isChangeRequest,
  type SeverityCategory,
} from "@/modules/dashboard/sla/sla-analysis";

export interface CompanySeverityBreakdown {
  company: string;
  severityCounts: Record<SeverityCategory, number>;
  total: number;
}

export interface CompanySeverityAnalysisResult {
  companies: CompanySeverityBreakdown[];
  grandTotalBySeverity: Record<SeverityCategory, number>;
  grandTotal: number;
  excludedCRs: number;
}

export function analyzeCompanySeverity(
  rows: CSVRow[]
): CompanySeverityAnalysisResult {
  // Exclude Change Requests
  const eligibleRows = rows.filter(
    (row) => !isChangeRequest(row)
  );

  // Keep only recognized severity categories
  const validRows = eligibleRows.filter((row) => {
    const severity = row["Severity"]?.trim();

    return SEVERITY_ORDER.includes(
      severity as SeverityCategory
    );
  });

  // Group issues by company
  const companyMap = new Map<
    string,
    Record<SeverityCategory, number>
  >();

  validRows.forEach((row) => {
    const company =
      row["Company"]?.trim() || "Unknown";

    const severity =
      row["Severity"]?.trim() as SeverityCategory;

    if (!companyMap.has(company)) {
      companyMap.set(company, {
        "Sev 1": 0,
        "Sev 2": 0,
        "Sev 3 - High": 0,
        "Sev 3 - Medium": 0,
        "Sev 4": 0,
      });
    }

    const counts = companyMap.get(company)!;
    counts[severity] += 1;
  });

  // Create company breakdown
  const companies: CompanySeverityBreakdown[] =
    Array.from(companyMap.entries()).map(
      ([company, severityCounts]) => {
        const total = SEVERITY_ORDER.reduce(
          (sum, severity) =>
            sum + severityCounts[severity],
          0
        );

        return {
          company,
          severityCounts,
          total,
        };
      }
    );

  // Sort companies by total issues: highest to lowest
  companies.sort((a, b) => b.total - a.total);

  // Calculate grand total for each severity
  const grandTotalBySeverity: Record<
    SeverityCategory,
    number
  > = {
    "Sev 1": 0,
    "Sev 2": 0,
    "Sev 3 - High": 0,
    "Sev 3 - Medium": 0,
    "Sev 4": 0,
  };

  companies.forEach((company) => {
    SEVERITY_ORDER.forEach((severity) => {
      grandTotalBySeverity[severity] +=
        company.severityCounts[severity];
    });
  });

  const grandTotal = companies.reduce(
    (sum, company) => sum + company.total,
    0
  );

  return {
    companies,
    grandTotalBySeverity,
    grandTotal,
    excludedCRs: rows.length - eligibleRows.length,
  };
}
