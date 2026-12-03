import type { CSVRow, DatasetProfile } from "@/types/dataset";

import { describeDateProblem, parseDateTime, suggestDateFix } from "@/modules/domain/date-time";
import { ALLOWED_VALUES, COLUMNS, DATE_COLUMNS } from "@/modules/domain/defect-domain";
import { isMissing } from "@/modules/profiling/missing-values";

import { analyzeCarryOver, type CarryOverAnalysis } from "./carry-over";
import { runRuleChecks, type RuleCheckOptions } from "./rule-checks";
import { LEVEL_ORDER, makeWarning, type RowWarning } from "./warnings";

const isNumeric = (v: string) => {
  const n = v.replace(/,/g, "").trim();
  return n !== "" && Number.isFinite(Number(n));
};

/** Values that differ only in casing or spacing share a key. */
const variantKey = (v: string) => v.trim().toLowerCase().replace(/\s+/g, " ");

const isBoolean = (v: string) =>
  ["true", "false", "yes", "no", "1", "0"].includes(v.trim().toLowerCase());

/** Checks that come from the column profile: missing, type, duplicate rows, formatting. */
function profileChecks(rows: CSVRow[], profile: DatasetProfile, carry: CarryOverAnalysis): RowWarning[] {
  const warnings: RowWarning[] = [];
  const columns = profile.columns;

  // Missing values with their business-rule category.
  profile.missingRecords.forEach((record) => {
    const type =
      record.category === "expected"
        ? "missing_expected"
        : record.category === "potential_issue"
          ? "missing_potential"
          : "missing_unclassified";

    warnings.push(
      makeWarning(type, record.rowIndex, [record.columnName], record.reason)
    );
  });

  // Values that do not match the column's type. The report's date columns are always dates,
  // whatever the profile guessed (a column of Excel date numbers looks numeric).
  const typeOf = (column: (typeof columns)[number]) =>
    DATE_COLUMNS.includes(column.name) ? "date" : column.type;

  rows.forEach((row, rowIndex) => {
    columns.forEach((column) => {
      const value = row[column.name];
      if (isMissing(value)) return;
      const text = value as string;
      const type = typeOf(column);

      if (type === "date") {
        if (parseDateTime(text) !== null) return;
        // Every date and SLA check needs the creation time, so say that they did not run.
        const skipped = column.name === COLUMNS.creation ? " Date order and SLA checks were skipped for this row." : "";
        const withTime = column.name === COLUMNS.creation || column.name === COLUMNS.respond;
        warnings.push(
          makeWarning("invalid_format", rowIndex, [column.name],
            `"${text}" is not a valid date: ${describeDateProblem(text)}.${skipped}`,
            { suggestion: suggestDateFix(text, withTime) ?? undefined })
        );
        return;
      }

      const bad =
        (type === "numeric" && !isNumeric(text)) ||
        (type === "boolean" && !isBoolean(text));

      if (bad) {
        warnings.push(
          makeWarning("invalid_format", rowIndex, [column.name],
            `"${text}" cannot be read as a ${type} value.`)
        );
      }
    });
  });

  // Fully identical rows.
  const groups = new Map<string, number[]>();
  rows.forEach((row, rowIndex) => {
    const key = JSON.stringify(columns.map((c) => row[c.name] ?? null));
    groups.set(key, [...(groups.get(key) ?? []), rowIndex]);
  });
  groups.forEach((group) => {
    // An unchanged defect carried into the next month's file is not a duplicate row.
    const indexes = group.filter((i) => !group.some((j) => j !== i && carry.chains.get(i)?.includes(j)));
    if (indexes.length < 2) return;
    indexes.forEach((rowIndex) => {
      const others = indexes.filter((i) => i !== rowIndex).map((i) => i + 1);
      warnings.push(
        makeWarning("duplicate_row", rowIndex, [],
          `Identical to row ${others.join(", ")}.`)
      );
    });
  });

  // Same categorical value written differently ("Closed" vs "closed ").
  // Only the rows that differ from the correct spelling are flagged: the official spelling
  // from the domain when the column has one, otherwise the spelling most rows use.
  columns
    .filter((c) => c.type === "categorical")
    .forEach((column) => {
      const variants = new Map<string, Map<string, number>>();
      rows.forEach((row) => {
        const value = row[column.name];
        if (isMissing(value)) return;
        const key = variantKey(value as string);
        const counts = variants.get(key) ?? new Map<string, number>();
        counts.set(value as string, (counts.get(value as string) ?? 0) + 1);
        variants.set(key, counts);
      });

      const canonical = new Map<string, string>();
      variants.forEach((counts, key) => {
        if (counts.size < 2) return;
        const official = ALLOWED_VALUES[column.name]?.find((v) => variantKey(v) === key);
        // Ties keep the spelling seen first (Map keeps insertion order).
        const common = [...counts].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
        canonical.set(key, official ?? common);
      });

      rows.forEach((row, rowIndex) => {
        const value = row[column.name];
        if (isMissing(value)) return;
        const key = variantKey(value as string);
        const expected = canonical.get(key);
        if (expected === undefined || value === expected) return;

        const sameCount = variants.get(key)?.get(expected) ?? 0;
        warnings.push(
          makeWarning("inconsistent_format", rowIndex, [column.name],
            `"${value}" should be written "${expected}"` +
              (sameCount ? ` like on ${sameCount} other ${sameCount === 1 ? "row" : "rows"}.` : "."),
            { suggestion: expected })
        );
      });
    });

  return warnings;
}

export interface RowIssues {
  rowIndex: number;
  warnings: RowWarning[];
  /** Worst level in the row, for sorting and row colouring. */
  level: RowWarning["level"];
}

/** All warnings for the dataset, grouped per row and sorted worst first inside a row. */
export function detectIssues(
  rows: CSVRow[],
  profile: DatasetProfile,
  aiWarnings: RowWarning[] = [],
  options: RuleCheckOptions = {}
): Map<number, RowIssues> {
  const carryOver = options.carryOver ?? analyzeCarryOver(rows, options.sources);
  const all = [...profileChecks(rows, profile, carryOver), ...runRuleChecks(rows, { ...options, carryOver }), ...aiWarnings];
  const byRow = new Map<number, RowIssues>();

  all.forEach((warning) => {
    const entry = byRow.get(warning.rowIndex) ?? {
      rowIndex: warning.rowIndex,
      warnings: [],
      level: "info" as const,
    };
    entry.warnings.push(warning);
    if (LEVEL_ORDER[warning.level] < LEVEL_ORDER[entry.level]) {
      entry.level = warning.level;
    }
    byRow.set(warning.rowIndex, entry);
  });

  byRow.forEach((entry) =>
    entry.warnings.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level])
  );

  return byRow;
}
