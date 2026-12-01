export type DataType =
  | "numeric"
  | "categorical"
  | "text"
  | "date"
  | "boolean"
  | "unknown";

export type CSVRow = Record<string, string | null>;

export interface ColumnProfile {
  name: string;
  type: DataType;
  totalCount: number;
  missingCount: number;
  missingPercentage: number;
  uniqueCount: number;
  duplicateCount: number;
  sampleValues: string[];
  numericStats?: {
    min: number;
    max: number;
    mean: number;
    median: number;
  };
}

export type MissingCategory =
  | "expected"
  | "unclassified"
  | "potential_issue";

export interface MissingDataSummary {
  totalMissing: number;
  expectedMissing: number;
  unclassifiedMissing: number;
  potentialIssues: number;
  rulesApplied: string[];
}

export interface MissingColumnAssessment {
  columnName: string;
  totalMissing: number;
  expectedMissing: number;
  unclassifiedMissing: number;
  potentialIssues: number;
}

export interface MissingRecord {
  rowIndex: number;
  columnName: string;
  category: MissingCategory;
  reason: string;
}

export interface DatasetProfile {
  fileName: string;
  totalRows: number;
  totalColumns: number;
  totalMissingCells: number;
  totalDuplicateRows: number;
  columns: ColumnProfile[];
  missingData: MissingDataSummary;
  missingAssessments: MissingColumnAssessment[];
  missingRecords: MissingRecord[];
}

