
import type { CSVRow } from "@/types/dataset";
import {
  normalizeStatus,
  isChangeRequest,
} from "@/modules/dashboard/sla/sla-analysis";

export interface CompanyStatusBreakdown {
  company: string;
  closed: number;
  carryForward: number;
  total: number;
  closedPercentage: number;
  carryForwardPercentage: number;
  totalPercentage: number;
}

export interface CompanyStatusAnalysisResult {
  totalIssues: number;
  companies: CompanyStatusBreakdown[];
  excludedCRs: number;
}

export function analyzeCompanyStatus(
  rows: CSVRow[]
): CompanyStatusAnalysisResult {
  // Exclude Change Requests using the same logic as SLA Analysis
  const eligibleRows = rows.filter(
    (row) => !isChangeRequest(row)
  );

  const totalIssues = eligibleRows.length;


  // Group issues by Company and Carry Forward column
  const companyMap = new Map<
    string,
    { closed: number; carryForward: number }
  >();

  eligibleRows.forEach((row) => {
    const company = row["Company"]?.trim() || "Unknown Company";
    const carryForwardStatus = normalizeStatus(row["Carry Forward"]);

    if (!companyMap.has(company)) {
      companyMap.set(company, {
        closed: 0,
        carryForward: 0,
      });
    }

    const companyData = companyMap.get(company)!;

    if (carryForwardStatus === "closed") {
      companyData.closed += 1;
    } else if (carryForwardStatus === "carry forward") {
      companyData.carryForward += 1;
    }
  });

  // Calculate counts and percentages for each company
  const companies: CompanyStatusBreakdown[] = Array.from(
    companyMap.entries()
  )
    .map(([company, counts]) => {
      const total = counts.closed + counts.carryForward;

      return {
        company,
        closed: counts.closed,
        carryForward: counts.carryForward,
        total,

        // Percentages compared with all non-CR issues
        closedPercentage: totalIssues
          ? (counts.closed / totalIssues) * 100
          : 0,

        carryForwardPercentage: totalIssues
          ? (counts.carryForward / totalIssues) * 100
          : 0,

        totalPercentage: totalIssues
          ? (total / totalIssues) * 100
          : 0,
      };
    })
    .sort((a, b) => b.total - a.total);

  return {
    totalIssues,
    companies,
    excludedCRs: rows.length - eligibleRows.length,
  };
}
