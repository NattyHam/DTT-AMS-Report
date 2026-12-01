import type { CSVRow } from "@/types/dataset";

import {
  COLUMNS,
  SLA_TARGETS,
  canonicalDefectType,
  defectTypeNumber,
  isCRStatus,
  isKnownStatus,
  toSeverity,
} from "@/modules/domain/defect-domain";

import {
  MONTH_NAMES,
  businessDaysBetween,
  businessHoursBetween,
  parseDateTime,
} from "@/modules/domain/date-time";

import { isMissing } from "@/modules/profiling/missing-values";
import { makeWarning, type RowWarning } from "./warnings";

const norm = (value: string | null | undefined) =>
  (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");

const has = (row: CSVRow, column: string) => column in row;

/**
 * Business-rule checks that need no AI.
 * Each check only runs when its columns exist, so other CSV layouts still work.
 */
export function runRuleChecks(rows: CSVRow[]): RowWarning[] {
  if (rows.length === 0) return [];

  const sample = rows[0];
  const warnings: RowWarning[] = [];

  // Tracking IDs used more than once.
  const idRows = new Map<string, number[]>();
  if (has(sample, COLUMNS.trackingId)) {
    rows.forEach((row, index) => {
      const id = row[COLUMNS.trackingId]?.trim();
      if (id) idRows.set(id, [...(idRows.get(id) ?? []), index]);
    });
  }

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
    const sameId = id ? idRows.get(id) ?? [] : [];
    if (sameId.length > 1) {
      const others = sameId.filter((i) => i !== rowIndex).map((i) => i + 1);
      add(["duplicate_id", rowIndex, [COLUMNS.trackingId], `Tracking ID "${id}" is also used on row ${others.join(", ")}.`]);
    }

    /* ---------- dates ---------- */

    const created = parseDateTime(value(COLUMNS.creation));
    const assigned = parseDateTime(value(COLUMNS.assignment));
    const responded = parseDateTime(value(COLUMNS.respond));
    const resolved = parseDateTime(value(COLUMNS.resolutionDate));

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

      const month = value(COLUMNS.month);
      const expectedMonth = MONTH_NAMES[created.getMonth()];
      if (month && norm(month) !== expectedMonth.toLowerCase()) {
        add(["month_mismatch", rowIndex, [COLUMNS.month], `Month is "${month}" but the defect was created in ${expectedMonth}.`, { suggestion: expectedMonth }]);
      }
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

    if (resolved) {
      const days = businessDaysBetween(created, resolved);
      const late = days > target.resolutionBusinessDays;

      if (late && sla === "within") {
        add(["sla_resolution", rowIndex, [COLUMNS.sla, COLUMNS.resolutionDate],
          `Resolved ${days} business day(s) after creation; ${severity} target is ${target.resolutionLabel}, but SLA is "Within".`,
          { suggestion: "Beyond" }]);
      }
    }

    if (responded && sla === "within") {
      const hours = target.clockHours
        ? (responded.getTime() - created.getTime()) / 3_600_000
        : businessHoursBetween(created, responded);

      if (hours > target.responseHours) {
        add(["sla_response", rowIndex, [COLUMNS.sla, COLUMNS.respond],
          `First response took ${hours.toFixed(1)} ${target.clockHours ? "" : "business "}hour(s); ${severity} target is ${target.responseLabel}, but SLA is "Within".`]);
      }
    }
  });

  return warnings;
}
