/**
 * Backlog ageing and response / resolution time against SLA targets.
 * Change Requests (CR status) are excluded, like the rest of the dashboard.
 */
import type { CSVRow } from "@/types/dataset";

import {
  COLUMNS,
  SEVERITIES,
  SLA_TARGETS,
  isCRStatus,
  isClosedStatus,
  isRejectedStatus,
  toSeverity,
  type Severity,
} from "@/modules/domain/defect-domain";
import {
  businessDaysBetween,
  businessHoursBetween,
  parseDateTime,
} from "@/modules/domain/date-time";

/* ---------------- Backlog ageing ---------------- */

export const AGE_BUCKETS = [
  { key: "0-7", label: "0–7 days", max: 7 },
  { key: "8-14", label: "8–14 days", max: 14 },
  { key: "15-30", label: "15–30 days", max: 30 },
  { key: "31-60", label: "31–60 days", max: 60 },
  { key: "60+", label: "Over 60 days", max: Infinity },
] as const;

export interface OpenItem {
  rowIndex: number;
  trackingId: string;
  company: string;
  severity: string;
  status: string;
  ageDays: number;
  description: string;
}

export interface BacklogAnalysis {
  openCount: number;
  /** bucket key -> severity -> count */
  buckets: { key: string; label: string; bySeverity: Record<Severity, number>; total: number }[];
  oldest: OpenItem[];
  medianAgeDays: number | null;
}

/** "34 Day(s)" -> 34 */
export function parseAgeing(value: string | null | undefined): number | null {
  const match = (value ?? "").match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : null;
}

const median = (values: number[]) => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

const emptyBySeverity = () =>
  Object.fromEntries(SEVERITIES.map((s) => [s, 0])) as Record<Severity, number>;

export function analyzeBacklog(rows: CSVRow[]): BacklogAnalysis {
  const open: OpenItem[] = [];

  rows.forEach((row, rowIndex) => {
    const status = row[COLUMNS.status];
    if (isCRStatus(status) || isClosedStatus(status) || isRejectedStatus(status)) return;
    const age = parseAgeing(row[COLUMNS.ageing]);
    if (age === null) return;

    open.push({
      rowIndex,
      trackingId: (row[COLUMNS.trackingId] ?? `Row ${rowIndex + 1}`).trim(),
      company: (row[COLUMNS.company] ?? "").trim() || "Unknown",
      severity: (row[COLUMNS.severity] ?? "").trim(),
      status: (status ?? "").trim(),
      ageDays: age,
      description: (row[COLUMNS.description] ?? "").trim(),
    });
  });

  const buckets = AGE_BUCKETS.map((b) => ({ key: b.key, label: b.label, bySeverity: emptyBySeverity(), total: 0 }));

  open.forEach((item) => {
    const index = AGE_BUCKETS.findIndex((b) => item.ageDays <= b.max);
    const bucket = buckets[index];
    const severity = toSeverity(item.severity);
    if (severity) bucket.bySeverity[severity] += 1;
    bucket.total += 1;
  });

  return {
    openCount: open.length,
    buckets,
    oldest: [...open].sort((a, b) => b.ageDays - a.ageDays).slice(0, 5),
    medianAgeDays: median(open.map((o) => o.ageDays)),
  };
}

/* ---------------- Response & resolution time ---------------- */

export interface TimelinessRow {
  severity: Severity;
  responseTarget: string;
  resolutionTarget: string;
  responded: number;
  medianResponseHours: number | null;
  responseWithinPct: number | null;
  resolved: number;
  medianResolutionDays: number | null;
  resolutionWithinPct: number | null;
}

export function analyzeTimeliness(rows: CSVRow[]): TimelinessRow[] {
  const bySeverity = new Map<Severity, { response: number[]; responseOk: number; resolution: number[]; resolutionOk: number }>();

  rows.forEach((row) => {
    if (isCRStatus(row[COLUMNS.status])) return;
    const severity = toSeverity(row[COLUMNS.severity]);
    const created = parseDateTime(row[COLUMNS.creation]);
    if (!severity || !created) return;

    const target = SLA_TARGETS[severity];
    const entry = bySeverity.get(severity) ?? { response: [], responseOk: 0, resolution: [], resolutionOk: 0 };

    const responded = parseDateTime(row[COLUMNS.respond]);
    if (responded && responded >= created) {
      const hours = target.clockHours
        ? (responded.getTime() - created.getTime()) / 3_600_000
        : businessHoursBetween(created, responded);
      entry.response.push(hours);
      if (hours <= target.responseHours) entry.responseOk += 1;
    }

    const resolved = parseDateTime(row[COLUMNS.resolutionDate]);
    if (resolved) {
      const days = businessDaysBetween(created, resolved);
      entry.resolution.push(days);
      if (days <= target.resolutionBusinessDays) entry.resolutionOk += 1;
    }

    bySeverity.set(severity, entry);
  });

  return SEVERITIES.map((severity) => {
    const e = bySeverity.get(severity);
    const target = SLA_TARGETS[severity];
    return {
      severity,
      responseTarget: target.responseLabel,
      resolutionTarget: target.resolutionLabel,
      responded: e?.response.length ?? 0,
      medianResponseHours: e ? median(e.response) : null,
      responseWithinPct: e && e.response.length ? (e.responseOk / e.response.length) * 100 : null,
      resolved: e?.resolution.length ?? 0,
      medianResolutionDays: e ? median(e.resolution) : null,
      resolutionWithinPct: e && e.resolution.length ? (e.resolutionOk / e.resolution.length) * 100 : null,
    };
  });
}
