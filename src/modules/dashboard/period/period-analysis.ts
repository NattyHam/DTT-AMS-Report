/**
 * Time period filtering and month-over-month summaries.
 * A row belongs to the month of its Creation Date/Time.
 */
import type { CSVRow } from "@/types/dataset";

import {
  COLUMNS,
  SEVERITIES,
  isCRStatus,
  isClosedStatus,
  isRejectedStatus,
  toSeverity,
  type Severity,
} from "@/modules/domain/defect-domain";
import { MONTH_NAMES, businessDaysBetween, parseDateTime, toDateKey } from "@/modules/domain/date-time";

export type Period =
  | { kind: "all" }
  | { kind: "month"; month: string } // "YYYY-MM"
  | { kind: "range"; from: string; to: string }; // "YYYY-MM-DD", either may be ""

export interface MonthOption {
  key: string;
  label: string;
  count: number;
}

export const monthLabel = (key: string, short = false) => {
  const [y, m] = key.split("-").map(Number);
  const name = MONTH_NAMES[m - 1] ?? key;
  return `${short ? name.slice(0, 3) : name} ${y}`;
};

const createdKey = (row: CSVRow) => {
  const d = parseDateTime(row[COLUMNS.creation]);
  return d ? toDateKey(d) : null;
};

export function listMonths(rows: CSVRow[]): MonthOption[] {
  const counts = new Map<string, number>();
  rows.forEach((row) => {
    const key = createdKey(row)?.slice(0, 7);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  return [...counts]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, count]) => ({ key, label: monthLabel(key), count }));
}

/** First and last creation day in the data ("YYYY-MM-DD"). */
export function dateBounds(rows: CSVRow[]): { min: string; max: string } | null {
  const keys = rows.map(createdKey).filter((k): k is string => k !== null).sort();
  return keys.length ? { min: keys[0], max: keys[keys.length - 1] } : null;
}

export function filterByPeriod(rows: CSVRow[], period: Period): CSVRow[] {
  if (period.kind === "all") return rows;
  return rows.filter((row) => {
    const key = createdKey(row);
    if (!key) return false;
    if (period.kind === "month") return key.startsWith(period.month);
    return (!period.from || key >= period.from) && (!period.to || key <= period.to);
  });
}

export function describePeriod(period: Period): string {
  if (period.kind === "all") return "All months";
  if (period.kind === "month") return monthLabel(period.month);
  const f = (k: string) => k.split("-").reverse().join("/");
  return `${period.from ? f(period.from) : "start"} – ${period.to ? f(period.to) : "end"}`;
}

/* ---------------- Month-over-month ---------------- */

export interface MonthSummary {
  key: string;
  label: string;
  /** Issues excluding CRs. */
  total: number;
  crs: number;
  within: number;
  beyond: number;
  /** Within / (within + beyond), %. */
  compliance: number | null;
  closed: number;
  carryForward: number;
  closedPct: number | null;
  highSev: number;
  open: number;
  medianResolutionDays: number | null;
  bySeverity: Record<Severity, number>;
}

const median = (values: number[]) => {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

export function summarizeMonths(rows: CSVRow[]): MonthSummary[] {
  const byMonth = new Map<string, CSVRow[]>();
  rows.forEach((row) => {
    const key = createdKey(row)?.slice(0, 7);
    if (key) byMonth.set(key, [...(byMonth.get(key) ?? []), row]);
  });

  return [...byMonth]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, monthRows]) => {
      const issues = monthRows.filter((r) => !isCRStatus(r[COLUMNS.status]));
      const value = (r: CSVRow, c: string) => (r[c] ?? "").trim().toLowerCase();

      const within = issues.filter((r) => value(r, COLUMNS.sla) === "within").length;
      const beyond = issues.filter((r) => value(r, COLUMNS.sla) === "beyond").length;
      const closed = issues.filter((r) => value(r, COLUMNS.carryForward) === "closed").length;
      const carryForward = issues.filter((r) => value(r, COLUMNS.carryForward) === "carry forward").length;

      const bySeverity = Object.fromEntries(SEVERITIES.map((s) => [s, 0])) as Record<Severity, number>;
      issues.forEach((r) => {
        const s = toSeverity(r[COLUMNS.severity]);
        if (s) bySeverity[s] += 1;
      });

      const resolutionDays = issues
        .map((r) => {
          const created = parseDateTime(r[COLUMNS.creation]);
          const resolved = parseDateTime(r[COLUMNS.resolutionDate]);
          return created && resolved ? businessDaysBetween(created, resolved) : null;
        })
        .filter((d): d is number => d !== null);

      return {
        key,
        label: monthLabel(key, true),
        total: issues.length,
        crs: monthRows.length - issues.length,
        within,
        beyond,
        compliance: within + beyond ? (within / (within + beyond)) * 100 : null,
        closed,
        carryForward,
        closedPct: closed + carryForward ? (closed / (closed + carryForward)) * 100 : null,
        highSev: bySeverity["Sev 1"] + bySeverity["Sev 2"],
        open: issues.filter((r) => !isClosedStatus(r[COLUMNS.status]) && !isRejectedStatus(r[COLUMNS.status])).length,
        medianResolutionDays: median(resolutionDays),
        bySeverity,
      };
    });
}
