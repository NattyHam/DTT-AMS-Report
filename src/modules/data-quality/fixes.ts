/**
 * Turning warnings that carry a suggestion into cell changes, for "apply all suggestions".
 * A suggestion is always the new value for the warning's first column.
 */
import type { CSVRow } from "@/types/dataset";

import { WARNING_CATALOG, type RowWarning, type WarningType } from "./warnings";

export interface SuggestedFix {
  rowIndex: number;
  column: string;
  from: string;
  value: string;
  warning: RowWarning;
}

/** The change a warning proposes, or null when it has none or the cell already holds it. */
export function fixOf(warning: RowWarning, row: CSVRow | undefined): SuggestedFix | null {
  const column = warning.columns[0];
  if (!warning.suggestion || !column || !row || !(column in row)) return null;
  const from = row[column] ?? "";
  if (from === warning.suggestion) return null;
  return { rowIndex: warning.rowIndex, column, from, value: warning.suggestion, warning };
}

export interface FixGroup {
  /** `${type}|${column}` */
  key: string;
  type: WarningType;
  label: string;
  column: string;
  /** AI suggestions need a human look, so they start unselected. */
  byAI: boolean;
  fixes: SuggestedFix[];
}

export interface FixPlan {
  groups: FixGroup[];
  /** Cells where two warnings suggest different values; left for the user to decide. */
  conflicts: { rowIndex: number; column: string; values: string[] }[];
}

/** Groups every applicable suggestion by check and column; one change per cell. */
export function planFixes(warnings: RowWarning[], rows: CSVRow[]): FixPlan {
  const byCell = new Map<string, SuggestedFix[]>();
  warnings.forEach((w) => {
    const fix = fixOf(w, rows[w.rowIndex]);
    if (!fix) return;
    const cell = `${fix.rowIndex}|${fix.column}`;
    byCell.set(cell, [...(byCell.get(cell) ?? []), fix]);
  });

  const groups = new Map<string, FixGroup>();
  const conflicts: FixPlan["conflicts"] = [];

  byCell.forEach((fixes) => {
    const values = [...new Set(fixes.map((f) => f.value))];
    if (values.length > 1) {
      conflicts.push({ rowIndex: fixes[0].rowIndex, column: fixes[0].column, values });
      return;
    }
    // Rule findings win over AI ones for the group a cell is listed under.
    const fix = fixes.find((f) => !f.warning.byAI) ?? fixes[0];
    const key = `${fix.warning.type}|${fix.column}`;
    const group = groups.get(key) ?? {
      key,
      type: fix.warning.type,
      label: WARNING_CATALOG[fix.warning.type].label,
      column: fix.column,
      byAI: fixes.every((f) => f.warning.byAI),
      fixes: [],
    };
    group.fixes.push(fix);
    groups.set(key, group);
  });

  return {
    groups: [...groups.values()].sort((a, b) => Number(a.byAI) - Number(b.byAI) || b.fixes.length - a.fixes.length),
    conflicts,
  };
}

/** Warnings like this one (same check, column, current value and suggestion) on other rows. */
export function similarFixes(warning: RowWarning, warnings: RowWarning[], rows: CSVRow[]): SuggestedFix[] {
  const base = fixOf(warning, rows[warning.rowIndex]);
  if (!base) return [];
  return warnings
    .filter((w) => w.type === warning.type)
    .map((w) => fixOf(w, rows[w.rowIndex]))
    .filter((f): f is SuggestedFix => !!f && f.column === base.column && f.from === base.from && f.value === base.value);
}
