import { CSVRow, ColumnProfile, DatasetProfile, DataType } from "@/types/dataset";
import { isMissing } from "./missing-values";
import { analyzeMissingData } from "./missing-data-analysis";

function parseNumeric(value: string): number | null {
  const cleaned = value.trim().replace(/,/g, "");

  if (!cleaned) return null;

  const parsed = Number(cleaned);

  return Number.isFinite(parsed) ? parsed : null;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function detectType(values: string[]): DataType {
  const valid = values.filter((v => !isMissing(v)));

  if (valid.length === 0) return "unknown";

  if (valid.every((v) => parseNumeric(v) !== null)) {
    return "numeric";
  }

  // A date, optionally followed by a time ("16/7/2026 10:00", "2026-07-16T10:00").
  const dateLike = valid.filter((v) =>
    /^\d{4}-\d{1,2}-\d{1,2}(?:[T\s]\d{1,2}:\d{2}.*)?$/.test(v.trim()) ||
    /^\d{1,2}\/\d{1,2}\/\d{4}(?:\s+\d{1,2}:\d{2}.*)?$/.test(v.trim())
  );

  if (dateLike.length / valid.length >= 0.8) {
    return "date";
  }

  const booleanValues = new Set(
    valid.map((v) => v.trim().toLowerCase())
  );

  if (
    [...booleanValues].every((v =>
      ["true", "false", "yes", "no"].includes(v)
    ))
  ) {
    return "boolean";
  }

  const uniqueRatio =
    new Set(valid.map((v => v.trim().toLowerCase()))).size /
    valid.length;

  if (uniqueRatio <= 0.5 || valid.length <= 20) {
    return "categorical";
  }

  return "text";
}

function profileColumn(
  name: string,
  values: string[]
): ColumnProfile {
  const missingCount = values.filter((v => isMissing(v))).length;
  const validValues = values.filter(v => !isMissing(v));
  const type = detectType(values);

  const uniqueValues = new Set(
    validValues.map((v => v.trim().toLowerCase()))
  );

  const base: ColumnProfile = {
    name,
    type,
    totalCount: values.length,
    missingCount,
    missingPercentage: values.length
      ? (missingCount / values.length) * 100
      : 0,
    uniqueCount: uniqueValues.size,
    duplicateCount: validValues.length - uniqueValues.size,
    sampleValues: [...new Set(validValues)].slice(0, 5),
  };

  if (type === "numeric") {
    const numbers = validValues
      .map(parseNumeric)
      .filter((v): v is number => v !== null);

    const sum = numbers.reduce((acc, v) => acc + v, 0);

    return {
      ...base,
      numericStats: {
        min: Math.min(...numbers),
        max: Math.max(...numbers),
        mean: sum / numbers.length,
        median: median(numbers),
      },
    };
  }

  return base;
}

export function profileDataset(
  rows: CSVRow[],
  fileName: string
): DatasetProfile {
  const columns = Object.keys(rows[0] ?? {});

  const columnProfiles = columns.map((column) =>
    profileColumn(
      column,
      rows.map((row) => row[column] ?? "")
    )
  );

  const totalMissingCells = columnProfiles.reduce(
    (sum, column) => sum + column.missingCount,
    0
  );

  const rowHashes = rows.map((row) =>
    JSON.stringify(columns.map((column) => row[column] ?? ""))
  );

  const totalDuplicateRows =
    rowHashes.length - new Set(rowHashes).size;

  const missingAnalysis = analyzeMissingData(rows, columns);

  return {
    fileName,
    totalRows: rows.length,
    totalColumns: columns.length,
    totalMissingCells,
    totalDuplicateRows,
    columns: columnProfiles,
    missingData: missingAnalysis.summary,
    missingAssessments: missingAnalysis.assessments,
    missingRecords: missingAnalysis.records,
  };
}