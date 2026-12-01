/**
 * One place that turns rows into every statistic the dashboard and the PDF report show,
 * so both always print the same numbers.
 */
import type { CSVRow } from "@/types/dataset";

import { analyzeCompanySeverity } from "./company-severity/company-severity-analysis";
import { analyzeCompanyStatus } from "./company/company-status-analysis";
import { analyzeDefectType } from "./defect-type/defect-type-analysis";
import { analyzeDistributions } from "./distribution/distribution-analysis";
import { analyzeIssueTrend } from "./issue-trend/issue-trend-analysis";
import { analyzeBacklog, analyzeTimeliness } from "./performance/performance-analysis";
import { filterByPeriod, summarizeMonths, type MonthOption, type MonthSummary, type Period } from "./period/period-analysis";
import { analyzeSeverityStatus } from "./severity-status/severity-status-analysis";
import { analyzeSLA } from "./sla/sla-analysis";
import { COLUMNS } from "@/modules/domain/defect-domain";

export const pct = (part: number, whole: number) => (whole ? (part / whole) * 100 : 0);

export const companyOf = (row: CSVRow) => (row[COLUMNS.company] ?? "").trim() || "Unknown Company";

export function analyze(rows: CSVRow[]) {
  return {
    dist: analyzeDistributions(rows),
    trend: analyzeIssueTrend(rows),
    sla: analyzeSLA(rows),
    company: analyzeCompanyStatus(rows),
    defect: analyzeDefectType(rows),
    severity: analyzeSeverityStatus(rows),
    companySeverity: analyzeCompanySeverity(rows),
    backlog: analyzeBacklog(rows),
    timeliness: analyzeTimeliness(rows),
  };
}

export type Analysis = ReturnType<typeof analyze>;

export function headline(a: Analysis) {
  const closed = a.company.companies.reduce((s, c) => s + c.closed, 0);
  const carry = a.company.companies.reduce((s, c) => s + c.carryForward, 0);
  const highSev = a.severity.breakdown
    .filter((b) => b.severity === "Sev 1" || b.severity === "Sev 2")
    .reduce((s, b) => s + b.total, 0);
  return {
    compliance: a.sla.filteredMetrics.compliancePercentage,
    closedPct: pct(closed, closed + carry),
    closed,
    carry,
    highSev,
    highSevPct: pct(highSev, a.dist.totalIssues),
  };
}

export type Headline = ReturnType<typeof headline>;

/** Latest month when the data spans several months (a monthly report), otherwise everything. */
export function defaultPeriod(months: MonthOption[]): Period {
  return months.length > 1 ? { kind: "month", month: months[months.length - 1].key } : { kind: "all" };
}

export function companiesIn(rows: CSVRow[]): [string, number][] {
  const counts = new Map<string, number>();
  rows.forEach((r) => counts.set(companyOf(r), (counts.get(companyOf(r)) ?? 0) + 1));
  return [...counts].sort((a, b) => a[0].localeCompare(b[0]));
}

/**
 * Everything for one report scope: a period, optionally narrowed to one company.
 * `all` = every company in the period (for benchmarks); `scoped` = the selection.
 */
export function buildScope(rows: CSVRow[], period: Period, company: string | null) {
  const periodRows = filterByPeriod(rows, period);
  const scopedRows = company ? periodRows.filter((r) => companyOf(r) === company) : periodRows;
  const all = analyze(periodRows);
  const scoped = company ? analyze(scopedRows) : all;

  const monthly = summarizeMonths(company ? rows.filter((r) => companyOf(r) === company) : rows);
  const focusMonth = period.kind === "month" ? period.month : null;
  const focusIndex = focusMonth ? monthly.findIndex((m) => m.key === focusMonth) : -1;

  return {
    periodRows,
    scopedRows,
    all,
    scoped,
    h: headline(scoped),
    hAll: headline(all),
    monthly,
    focusMonth,
    current: focusIndex >= 0 ? monthly[focusIndex] : null,
    previous: focusIndex > 0 ? monthly[focusIndex - 1] : (null as MonthSummary | null),
  };
}

export type Scope = ReturnType<typeof buildScope>;
