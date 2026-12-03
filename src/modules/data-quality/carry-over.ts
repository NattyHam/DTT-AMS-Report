/**
 * Defects that appear in more than one monthly file.
 *
 * A defect still open at month end is listed again in the next month's report with the same
 * Tracking ID and the same Creation Date/Time, usually with a newer Status. When several monthly
 * files are loaded together, those rows are one defect, not duplicates: every row stays visible for
 * the data checks, but statistics use only the row from the latest report.
 *
 * Rows only count as the same defect when they come from different files. Two rows with the same ID
 * in one file, or with different creation times, are real duplicates.
 */
import type { CSVRow } from "@/types/dataset";

import { MONTH_NAMES, parseDateTime, toDateKey } from "@/modules/domain/date-time";
import { COLUMNS } from "@/modules/domain/defect-domain";

export interface CarryOverAnalysis {
  /** Report month of each file ("YYYY-MM"): its newest creation month that holds enough rows. */
  reportMonth: Map<string, string | null>;
  /** Row -> every row of the same defect, oldest report first (only for defects in 2+ files). */
  chains: Map<number, number[]>;
  /** Rows replaced by the same defect's row in a later report; "latest" statistics leave them out. */
  superseded: Set<number>;
  /** Report month of each row's file. */
  rowReportMonth: (string | null)[];
  /** Row -> other rows using its Tracking ID that are NOT the same defect (real duplicates). */
  duplicates: Map<number, { rowIndex: number; reason: "same_file" | "other_defect" }[]>;
}

const id = (row: CSVRow) => (row[COLUMNS.trackingId] ?? "").trim();

/** Same creation moment, whatever the spelling ("1/7/2026 9:15" vs "01/07/2026 09:15"). */
function creationKey(row: CSVRow): string {
  const raw = (row[COLUMNS.creation] ?? "").trim();
  return parseDateTime(raw)?.getTime().toString() ?? raw.toLowerCase();
}

export function monthKeyLabel(key: string | null | undefined): string {
  if (!key) return "unknown month";
  const [y, m] = key.split("-").map(Number);
  return `${MONTH_NAMES[m - 1] ?? key} ${y}`;
}

function reportMonths(rows: CSVRow[], sources: string[]): Map<string, string | null> {
  const counts = new Map<string, Map<string, number>>();
  rows.forEach((row, i) => {
    const date = parseDateTime(row[COLUMNS.creation]);
    if (!date) return;
    const month = toDateKey(date).slice(0, 7);
    const perFile = counts.get(sources[i]) ?? new Map<string, number>();
    perFile.set(month, (perFile.get(month) ?? 0) + 1);
    counts.set(sources[i], perFile);
  });
  const result = new Map<string, string | null>();
  new Set(sources).forEach((file) => {
    const perFile = counts.get(file);
    if (!perFile) return result.set(file, null);
    // A monthly report holds that month's new defects plus older carried ones, so its month is the
    // newest creation month, as long as enough rows have it (one mistyped date must not move it).
    const total = [...perFile.values()].reduce((a, b) => a + b, 0);
    const enough = Math.max(2, Math.ceil(total * 0.1));
    const months = [...perFile.keys()].sort().reverse();
    result.set(file, months.find((m) => perFile.get(m)! >= enough) ?? months[0]);
  });
  return result;
}

/**
 * @param sources file name of each row; without it (or with one file) no row is treated as carried.
 */
export function analyzeCarryOver(rows: CSVRow[], sources?: readonly string[]): CarryOverAnalysis {
  const src = rows.map((_, i) => sources?.[i] ?? "");
  const fileOrder = [...new Set(src)];
  const reportMonth = reportMonths(rows, src);
  const chains = new Map<number, number[]>();
  const superseded = new Set<number>();
  const duplicates: CarryOverAnalysis["duplicates"] = new Map();

  const byId = new Map<string, number[]>();
  rows.forEach((row, i) => {
    const key = id(row);
    if (key) byId.set(key, [...(byId.get(key) ?? []), i]);
  });

  const addDuplicate = (a: number, b: number, reason: "same_file" | "other_defect") => {
    duplicates.set(a, [...(duplicates.get(a) ?? []), { rowIndex: b, reason }]);
  };

  // Older report first: by report month, then by the order the files were loaded.
  const reportOrder = (i: number) => [reportMonth.get(src[i]) ?? "", fileOrder.indexOf(src[i])] as const;
  const older = (a: number, b: number) => {
    const [ma, fa] = reportOrder(a);
    const [mb, fb] = reportOrder(b);
    return ma.localeCompare(mb) || fa - fb || a - b;
  };

  byId.forEach((indexes) => {
    if (indexes.length < 2) return;

    // Different creation time under one ID: different defects sharing an ID.
    const byDefect = new Map<string, number[]>();
    indexes.forEach((i) => byDefect.set(creationKey(rows[i]), [...(byDefect.get(creationKey(rows[i])) ?? []), i]));
    if (byDefect.size > 1) {
      byDefect.forEach((group) =>
        group.forEach((i) => indexes.filter((j) => !group.includes(j)).forEach((j) => addDuplicate(i, j, "other_defect")))
      );
    }

    byDefect.forEach((group) => {
      // Same defect twice in one file is a duplicate; across files it is the same defect carried on.
      const perFile = new Map<string, number[]>();
      group.forEach((i) => perFile.set(src[i], [...(perFile.get(src[i]) ?? []), i]));
      perFile.forEach((same) => {
        if (same.length > 1) same.forEach((i) => same.filter((j) => j !== i).forEach((j) => addDuplicate(i, j, "same_file")));
      });

      if (perFile.size < 2) return;
      const chain = [...perFile.values()].map((same) => same[0]).sort(older);
      chain.forEach((i) => chains.set(i, chain));
      chain.slice(0, -1).forEach((i) => superseded.add(i));
    });
  });

  return { reportMonth, chains, superseded, duplicates, rowReportMonth: src.map((f) => reportMonth.get(f) ?? null) };
}

/**
 * How statistics pick one row per carried-over defect:
 * - "latest": the row from the newest report (how the defect ended up; for the overall picture).
 * - "reported": the row from the report of the month the defect was created, i.e. what that
 *   month's report said at the time. A month then shows the same numbers as its own report.
 */
export type StatusView = "latest" | "reported";

/** Indexes of the rows statistics use: every row except older/newer copies of carried-over defects. */
export function statRowIndexes(rows: CSVRow[], carry: CarryOverAnalysis, view: StatusView): number[] {
  const skip = new Set<number>();
  if (view === "latest") {
    carry.superseded.forEach((i) => skip.add(i));
  } else {
    new Set(carry.chains.values()).forEach((chain) => {
      const created = parseDateTime(rows[chain[0]][COLUMNS.creation]);
      const month = created ? toDateKey(created).slice(0, 7) : null;
      // The newest report up to the creation month; if the defect was first reported later, its first report.
      const upTo = month ? chain.filter((i) => (carry.rowReportMonth[i] ?? "") <= month) : [];
      const keep = upTo.at(-1) ?? chain[0];
      chain.forEach((i) => i !== keep && skip.add(i));
    });
  }
  return rows.map((_, i) => i).filter((i) => !skip.has(i));
}

/** "the August 2026 report (mock_august_2026.csv)" */
export function describeReport(analysis: CarryOverAnalysis, file: string): string {
  return `the ${monthKeyLabel(analysis.reportMonth.get(file))} report${file ? ` (${file})` : ""}`;
}
