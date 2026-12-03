import type { CSVRow } from "@/types/dataset";

import {
  COLUMNS,
  SLA_TARGETS,
  canonicalDefectType,
  defectTypeNumber,
  isCRStatus,
  isClosedStatus,
  isKnownStatus,
  isOpenStatus,
  isRejectedStatus,
  toSeverity,
} from "@/modules/domain/defect-domain";

import {
  MONTH_NAMES,
  businessDaysBetween,
  businessHoursBetween,
  formatReportDate,
  parseDateTime,
  parseMonthValue,
} from "@/modules/domain/date-time";
import { yearsWithoutHolidayCalendar } from "@/modules/domain/holidays";

import { isMissing } from "@/modules/profiling/missing-values";
import { analyzeCarryOver, describeReport, type CarryOverAnalysis } from "./carry-over";
import { makeWarning, type RowWarning } from "./warnings";

const norm = (value: string | null | undefined) =>
  (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");

/** Dates before this year, or more than a year ahead of today, are almost always typos. */
const MIN_YEAR = 2000;

/** Note added to SLA messages when a holiday calendar is missing for the years involved. */
function holidayNote(...dates: Date[]): string {
  const missing = yearsWithoutHolidayCalendar(dates.map((d) => d.getFullYear()));
  return missing.length
    ? ` (no holiday calendar for ${missing.join(", ")}: only weekends were excluded)`
    : "";
}

export interface RuleCheckOptions {
  /** "Today", for the unlikely-date check. Defaults to now. */
  today?: Date;
  /** File name of each row, when several monthly files are loaded together. */
  sources?: readonly string[];
  /** Already computed from `sources` (detectIssues shares it with the profile checks). */
  carryOver?: CarryOverAnalysis;
}

/**
 * Business-rule checks that need no AI.
 * Each check only runs when its columns exist, so other CSV layouts still work.
 */
export function runRuleChecks(rows: CSVRow[], options: RuleCheckOptions = {}): RowWarning[] {
  if (rows.length === 0) return [];

  const maxYear = (options.today ?? new Date()).getFullYear() + 1;

  const warnings: RowWarning[] = [];

  // Tracking IDs used more than once: the same defect carried into a later monthly file, or a real duplicate.
  const carry = options.carryOver ?? analyzeCarryOver(rows, options.sources);
  const fileOf = (i: number) => options.sources?.[i] ?? "";

  rows.forEach((row, rowIndex) => {
    const add = (w: Parameters<typeof makeWarning>) =>
      warnings.push(makeWarning(...w));

    const value = (column: string) =>
      isMissing(row[column]) ? null : (row[column] as string).trim();

    /* ---------- allowed values ---------- */

    const severityRaw = value(COLUMNS.severity);
    const severity = toSeverity(severityRaw);
    if (severityRaw && !severity) {
      add(["invalid_value", rowIndex, [COLUMNS.severity], `"${severityRaw}" is not a valid Severity.`]);
    }

    const status = value(COLUMNS.status);
    if (status && !isKnownStatus(status)) {
      add(["invalid_value", rowIndex, [COLUMNS.status], `"${status}" is not a known Status.`]);
    }

    const defectType = value(COLUMNS.defectType);
    if (defectType && !canonicalDefectType(defectType)) {
      add(["invalid_value", rowIndex, [COLUMNS.defectType], `"${defectType}" is not one of the 18 Defect Types.`]);
    }

    const sla = norm(value(COLUMNS.sla));
    if (sla && sla !== "within" && sla !== "beyond") {
      add(["invalid_value", rowIndex, [COLUMNS.sla], `SLA must be Within or Beyond, found "${value(COLUMNS.sla)}".`]);
    }

    const carryForward = norm(value(COLUMNS.carryForward));
    if (carryForward && carryForward !== "closed" && carryForward !== "carry forward") {
      add(["invalid_value", rowIndex, [COLUMNS.carryForward], `Carry Forward must be Closed or Carry Forward, found "${value(COLUMNS.carryForward)}".`]);
    }

    /* ---------- duplicate Tracking ID ---------- */

    const id = value(COLUMNS.trackingId);
    const duplicates = carry.duplicates.get(rowIndex) ?? [];
    const sameFile = duplicates.filter((d) => d.reason === "same_file").map((d) => d.rowIndex + 1);
    const otherDefect = duplicates.filter((d) => d.reason === "other_defect");
    if (sameFile.length) {
      add(["duplicate_id", rowIndex, [COLUMNS.trackingId],
        `Tracking ID "${id}" is also used on row ${sameFile.join(", ")}${options.sources ? " of the same file" : ""}.`]);
    }
    if (otherDefect.length) {
      const list = otherDefect.map((d) => `row ${d.rowIndex + 1} (created ${rows[d.rowIndex][COLUMNS.creation] ?? "?"})`).join(", ");
      add(["duplicate_id", rowIndex, [COLUMNS.trackingId],
        `Tracking ID "${id}" is also used for a different defect: ${list}.`]);
    }

    const chain = carry.chains.get(rowIndex);
    if (chain) {
      const position = chain.indexOf(rowIndex);
      const others = chain.filter((i) => i !== rowIndex).map((i) => `row ${i + 1} in ${describeReport(carry, fileOf(i))}`);
      const latest = position === chain.length - 1;
      add(["carried_over", rowIndex, [COLUMNS.trackingId],
        latest
          ? `Carried over: the same defect is also on ${others.join(", ")}. This is the latest row; statistics use it.`
          : `Carried over: the same defect is listed again on ${others.join(", ")}. Statistics use the latest row instead of this one.`]);

      // A closed or rejected defect should not come back in a later report unless it was reopened.
      const next = chain[position + 1];
      const statusHere = value(COLUMNS.status);
      if (next !== undefined && (isClosedStatus(statusHere) || isRejectedStatus(statusHere))) {
        add(["carry_over_status", rowIndex, [COLUMNS.status],
          `Status is "${statusHere}" here, but the defect appears again on row ${next + 1} in ${describeReport(carry, fileOf(next))} with status "${rows[next][COLUMNS.status] ?? ""}". Was it reopened?`]);
      }
    }

    /* ---------- dates ---------- */

    // A readable date with a mistyped year ("2062", Buddhist year "2569") passes every format check.
    // It is reported once here and then treated as unknown, so it does not also fail the SLA checks.
    const readDate = (column: string) => {
      const date = parseDateTime(value(column));
      if (date && (date.getFullYear() < MIN_YEAR || date.getFullYear() > maxYear)) {
        const buddhist = date.getFullYear() - 543;
        const isBuddhist = buddhist >= MIN_YEAR && buddhist <= maxYear;
        const fixed = new Date(date);
        fixed.setFullYear(buddhist);
        add(["date_range", rowIndex, [column],
          `Year ${date.getFullYear()} in ${column} looks like a typo${isBuddhist ? ` (Buddhist year? It is ${buddhist} in the Gregorian calendar)` : ""}.`,
          isBuddhist ? { suggestion: formatReportDate(fixed, column === COLUMNS.creation || column === COLUMNS.respond) } : {}]);
        return null;
      }
      return date;
    };

    const created = readDate(COLUMNS.creation);
    const assigned = readDate(COLUMNS.assignment);
    const responded = readDate(COLUMNS.respond);
    const resolved = readDate(COLUMNS.resolutionDate);

    if (created) {
      const createdDay = new Date(created.getFullYear(), created.getMonth(), created.getDate());

      if (assigned && assigned < createdDay) {
        add(["date_order", rowIndex, [COLUMNS.assignment, COLUMNS.creation], "AMS Assignment Date is before the Creation Date."]);
      }
      if (responded && responded < created) {
        add(["date_order", rowIndex, [COLUMNS.respond, COLUMNS.creation], "Respond Date/Time is before the Creation Date/Time."]);
      }
      if (resolved && resolved < createdDay) {
        add(["date_order", rowIndex, [COLUMNS.resolutionDate, COLUMNS.creation], "Resolution Date is before the Creation Date."]);
      }
    }

    /* ---------- Month column (may carry a year: "July 2026", "7/2026") ---------- */

    const monthRaw = value(COLUMNS.month);
    if (monthRaw) {
      const month = parseMonthValue(monthRaw);
      if (!month) {
        add(["invalid_value", rowIndex, [COLUMNS.month], `"${monthRaw}" is not a month.`,
          created ? { suggestion: MONTH_NAMES[created.getMonth()] } : {}]);
      } else if (created) {
        const createdMonth = created.getMonth() + 1;
        const createdYear = created.getFullYear();
        const wrongMonth = month.month !== createdMonth;
        const wrongYear = month.year !== null && month.year !== createdYear;
        if (wrongMonth || wrongYear) {
          const expected = MONTH_NAMES[createdMonth - 1] + (month.year !== null ? ` ${createdYear}` : "");
          add(["month_mismatch", rowIndex, [COLUMNS.month],
            `Month is "${monthRaw}" but the defect was created in ${MONTH_NAMES[createdMonth - 1]} ${createdYear}.`,
            { suggestion: expected }]);
        }
      }
    }

    /* ---------- Status vs Resolution Date ---------- */

    if (resolved && isOpenStatus(status)) {
      add(["status_date_conflict", rowIndex, [COLUMNS.resolutionDate, COLUMNS.status],
        `Status "${status}" says the fix is not finished, but a Resolution Date (${value(COLUMNS.resolutionDate)}) is filled.`]);
    }

    /* ---------- Carry Forward & CR rules ---------- */

    const isCR = isCRStatus(status);

    if (isCR && carryForward && carryForward !== "carry forward") {
      add(["carry_forward_rule", rowIndex, [COLUMNS.carryForward, COLUMNS.status], "Change Requests (CR status) should be Carry Forward.", { suggestion: "Carry Forward" }]);
    }

    if (!isCR && sla === "within" && carryForward && carryForward !== "closed") {
      add(["carry_forward_rule", rowIndex, [COLUMNS.carryForward, COLUMNS.sla], "Issues within SLA should be Closed (only CR status is carried forward).", { suggestion: "Closed" }]);
    }

    // CR status and Defect Type 15 should go together, in both directions.
    // (CR classification itself stays status-based; this only flags the inconsistency.)
    const isTypeCR = defectTypeNumber(defectType) === 15;
    if (isCR && defectType && !isTypeCR) {
      add(["defect_type_mismatch", rowIndex, [COLUMNS.defectType, COLUMNS.status], `Status is "${status}" (a CR) but Defect Type is "${defectType}".`, { suggestion: "15_Change Request" }]);
    }
    if (!isCR && status && isTypeCR) {
      add(["defect_type_mismatch", rowIndex, [COLUMNS.defectType, COLUMNS.status], `Defect Type is 15_Change Request but Status "${status}" is not a CR status.`]);
    }

    /* ---------- SLA computed from dates (CRs are outside SLA) ---------- */

    if (isCR || !severity || !created || (sla !== "within" && sla !== "beyond")) {
      return;
    }

    const target = SLA_TARGETS[severity];

    const resolutionDays = resolved ? businessDaysBetween(created, resolved) : null;
    const resolutionLate = resolutionDays !== null && resolutionDays > target.resolutionBusinessDays;

    const responseHours = responded
      ? target.clockHours
        ? (responded.getTime() - created.getTime()) / 3_600_000
        : businessHoursBetween(created, responded)
      : null;
    const responseLate = responseHours !== null && responseHours > target.responseHours;
    const hoursText = (h: number) => `${h.toFixed(1)} ${target.clockHours ? "" : "business "}hour(s)`;

    if (sla === "within" && resolutionLate) {
      add(["sla_resolution", rowIndex, [COLUMNS.sla, COLUMNS.resolutionDate],
        `Resolved ${resolutionDays} business day(s) after creation; ${severity} target is ${target.resolutionLabel}, but SLA is "Within".${holidayNote(created, resolved!)}`,
        { suggestion: "Beyond" }]);
    }

    if (sla === "within" && responseLate) {
      add(["sla_response", rowIndex, [COLUMNS.sla, COLUMNS.respond],
        `First response took ${hoursText(responseHours!)}; ${severity} target is ${target.responseLabel}, but SLA is "Within".${holidayNote(created, responded!)}`,
        { suggestion: "Beyond" }]);
    }

    // The other direction: "Beyond" although both targets were met. Needs the resolution date;
    // a missing response time is not held against it.
    if (sla === "beyond" && resolutionDays !== null && !resolutionLate && !responseLate) {
      const response = responseHours !== null ? ` and first response took ${hoursText(responseHours)}` : "";
      add(["sla_resolution", rowIndex, [COLUMNS.sla, COLUMNS.resolutionDate],
        `Resolved ${resolutionDays} business day(s) after creation${response}; both are within the ${severity} targets, but SLA is "Beyond".${holidayNote(created, resolved!)}`,
        { suggestion: "Within" }]);
    }
  });

  return warnings;
}

/**
 * Years that the SLA checks touch (creation, response and resolution dates) but that have no
 * holiday calendar in holidays.ts. Business time in those years only skips weekends.
 */
export function yearsMissingHolidays(rows: CSVRow[], today = new Date()): number[] {
  const maxYear = today.getFullYear() + 1;
  const years: number[] = [];
  rows.forEach((row) => {
    if (isCRStatus(row[COLUMNS.status])) return;
    [COLUMNS.creation, COLUMNS.respond, COLUMNS.resolutionDate].forEach((column) => {
      const year = parseDateTime(row[column])?.getFullYear();
      if (year && year >= MIN_YEAR && year <= maxYear) years.push(year);
    });
  });
  return yearsWithoutHolidayCalendar(years);
}
