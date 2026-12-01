import {
  CSVRow,
  MissingDataSummary,
  MissingColumnAssessment,
  MissingRecord,
} from "@/types/dataset";

import { isMissing } from "./missing-values";

// Normalize values before comparison
const normalize = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[\s\_-]+/g, " ");

const normalizeStatus = (value: string) =>
  normalize(value).replace(/^\d+\s*/, "");

const STATUS_COLUMN_NAMES = [
  "status",
  "issue status",
  "defect status",
  "resolution status",
];

const RESOLUTION_DATE_COLUMN_NAMES = [
  "resolution date",
  "resolved date",
  "date resolved",
  "closed date",
  "closure date",
];

const EXPECTED_MISSING_STATUSES = [
  "issue assigned pending resolution",
  "issue pending functional team review",
  "issue fixed ready for retest",
  "issue pending user clarification",
  "issue rejected",
  "cr pending develop",
  "cr pending deployment",
  "issue pending review",
  "issue pending deployment",
];

const RESOLVED_STATUSES = [
  "issue closed",
];

export interface MissingAnalysisResult {
  summary: MissingDataSummary;
  assessments: MissingColumnAssessment[];
  records: MissingRecord[];
}

export function analyzeMissingData(
  rows: CSVRow[],
  columns: string[],
): MissingAnalysisResult {
  const records: MissingRecord[] = [];
  const rulesApplied: string[] = [];

  // Find context columns using normalized column names
  const statusColumn = columns.find((column) =>
    STATUS_COLUMN_NAMES.some(
      (name) => normalize(name) === normalize(column)
    )
  );

  const resolutionDateColumn = columns.find((column =>
    RESOLUTION_DATE_COLUMN_NAMES.some(
      (name) => normalize(name) === normalize(column)
    )
  ));

  // Context-aware rule can only be applied when both columns exist
  if (statusColumn && resolutionDateColumn) {
    rulesApplied.push(
      `${statusColumn} + ${resolutionDateColumn} status rule`
    );
  }

  rows.forEach((row, rowIndex) => {
    columns.forEach((column) => {
      const value = row[column];

      if (!isMissing(value)) return;

      let category: MissingRecord["category"] = "unclassified";
      let reason = "Missing value with no applicable context rule.";

      // Context-aware assessment for Resolution Date
      if (
        statusColumn &&
        resolutionDateColumn &&
        column === resolutionDateColumn
      ) {
        const rawStatus = row[statusColumn] ?? "";
        const status = normalizeStatus(rawStatus);

        const isExpected = EXPECTED_MISSING_STATUSES.some(
          (s) => normalizeStatus(s) === status
        );

        const isResolved = RESOLVED_STATUSES.some(
          (s) => normalizeStatus(s) === status
        );

        if (isExpected) {
          category = "expected";
          reason = `Resolution Date is missing for status "${rawStatus}". This may be expected based on the issue status.`;
        } else if (isResolved) {
          category = "potential_issue";
          reason = `Issue is "${rawStatus}" but Resolution Date is missing.`;
        } else {
          category = "unclassified";
          reason = rawStatus
            ? `Resolution Date is missing for status "${rawStatus}", but no rule is available to assess it.`
            : "Resolution Date and Status are both missing or unavailable.";
        }
      }

        records.push({
        rowIndex,
        columnName: column,
        category,
        reason,
        });
    });
  });

  // Summary counts
  const expectedMissing = records.filter(
    (record) => record.category === "expected"
  ).length;

  const unclassifiedMissing = records.filter(
    (record) => record.category === "unclassified"
  ).length;

  const potentialIssues = records.filter(
    (record) => record.category === "potential_issue"
  ).length;

  // Per-column assessments
  const assessments = columns.map((column) => {
    const columnRecords = records.filter(
      (record) => record.columnName === column
    );

    return {
      columnName: column,
      totalMissing: columnRecords.length,
      expectedMissing: columnRecords.filter(
        (record) => record.category === "expected"
      ).length,
      unclassifiedMissing: columnRecords.filter(
        (record) => record.category === "unclassified"
      ).length,
      potentialIssues: columnRecords.filter(
        (record) => record.category === "potential_issue"
      ).length,
    };
  });

  return {
    summary: {
      totalMissing: records.length,
      expectedMissing,
      unclassifiedMissing,
      potentialIssues,
      rulesApplied,
    },
    assessments,
    records,
  };
}