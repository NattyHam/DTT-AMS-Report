
import type { CSVRow } from "@/types/dataset";
import {
  normalizeStatus,
  isChangeRequest,
} from "@/modules/dashboard/sla/sla-analysis";

export const DEFECT_TYPE_ORDER = Array.from(
  { length: 18 },
  (_, index) => String(index + 1)
);

export interface DefectTypeBreakdown {
  defectType: string;
  closed: number;
  carryForward: number;
  total: number;
  closedPercentage: number;
  carryForwardPercentage: number;
  totalPercentage: number;
}

export interface DefectTypeAnalysisResult {
  totalIssues: number;
  defectTypes: DefectTypeBreakdown[];
  top3DefectTypes: DefectTypeBreakdown[];
  excludedCRs: number;
}

export function analyzeDefectType(
  rows: CSVRow[]
): DefectTypeAnalysisResult {
  // Exclude Change Requests using the same logic as SLA Analysis
  const eligibleRows = rows.filter(
    (row) => !isChangeRequest(row)
  );

  const totalIssues = eligibleRows.length;

    // Initialize only defect types found in the CSV
    const defectTypeMap = new Map<
    string,
    { closed: number; carryForward: number }
    >();

  // Count Closed and Carry Forward for each defect type
  eligibleRows.forEach((row) => {
    const rawDefectType = row["Defect Type"]?.trim();
    const defectType = rawDefectType || "Unknown";
    const carryForwardStatus = normalizeStatus(row["Carry Forward"]);

    // Create entry for unexpected defect types
    if (!defectTypeMap.has(defectType)) {
      defectTypeMap.set(defectType, {
        closed: 0,
        carryForward: 0,
      });
    }

    const defectData = defectTypeMap.get(defectType)!;

    if (carryForwardStatus === "closed") {
      defectData.closed += 1;
    } else if (carryForwardStatus === "carry forward") {
      defectData.carryForward += 1;
    }
  });

  // Calculate counts and percentages
  const defectTypes: DefectTypeBreakdown[] = Array.from(
    defectTypeMap.entries()
  )
    .map(([defectType, counts]) => {
      const total = counts.closed + counts.carryForward;

      return {
        defectType,
        closed: counts.closed,
        carryForward: counts.carryForward,
        total,

        // Percentage compared with all eligible issues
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
    .sort((a, b) => {
      const aIndex = DEFECT_TYPE_ORDER.indexOf(a.defectType);
      const bIndex = DEFECT_TYPE_ORDER.indexOf(b.defectType);

      // Keep numbered defect types in order; Unknown/extra types at the end
      if (aIndex !== -1 && bIndex !== -1) {
        return aIndex - bIndex;
      }

      if (aIndex !== -1) return -1;
      if (bIndex !== -1) return 1;

      return a.defectType.localeCompare(b.defectType);
    });

  // Top 3 based on total issue count
  const top3DefectTypes = [...defectTypes]
    .filter((item) => item.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 3);

  return {
    totalIssues,
    defectTypes,
    top3DefectTypes,
    excludedCRs: rows.length - eligibleRows.length,
  };
}
