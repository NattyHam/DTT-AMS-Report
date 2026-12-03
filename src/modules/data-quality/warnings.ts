export type WarningLevel = "error" | "warning" | "info";
export type WarningSource = "profile" | "rule" | "ai";

export const WARNING_CATALOG = {
  missing_potential: {
    label: "Missing Value (Potential Issue)",
    level: "error",
    source: "profile",
    description: "Value is missing although the row status says it should be filled.",
  },
  missing_unclassified: {
    label: "Missing Value",
    level: "warning",
    source: "profile",
    description: "Value is missing and no business rule explains it.",
  },
  missing_expected: {
    label: "Missing Value (Expected)",
    level: "info",
    source: "profile",
    description: "Value is missing, which matches the business logic for this status.",
  },
  invalid_format: {
    label: "Invalid Format",
    level: "error",
    source: "profile",
    description: "Value cannot be read as the column's data type (date, number...).",
  },
  invalid_value: {
    label: "Invalid Value",
    level: "error",
    source: "rule",
    description: "Value is not one of the allowed values for this column.",
  },
  duplicate_row: {
    label: "Duplicate Row",
    level: "warning",
    source: "profile",
    description: "Another row has exactly the same values.",
  },
  duplicate_id: {
    label: "Duplicate Tracking ID",
    level: "error",
    source: "rule",
    description: "The same Tracking ID is used by more than one row.",
  },
  carried_over: {
    label: "Carried Over",
    level: "info",
    source: "rule",
    description: "The same defect (Tracking ID and creation time) is in more than one monthly file; statistics count it once, from the latest report.",
  },
  carry_over_status: {
    label: "Closed but Listed Again",
    level: "warning",
    source: "rule",
    description: "The defect is closed or rejected in one monthly file but appears again in a later one.",
  },
  inconsistent_format: {
    label: "Inconsistent Format",
    level: "info",
    source: "profile",
    description: "Same value written with different casing or spacing.",
  },
  date_order: {
    label: "Date Order",
    level: "error",
    source: "rule",
    description: "A date happens before the defect was created.",
  },
  date_range: {
    label: "Unlikely Date",
    level: "warning",
    source: "rule",
    description: "The year is far in the past or future, usually a typo (2062 for 2026).",
  },
  status_date_conflict: {
    label: "Status vs Resolution Date",
    level: "warning",
    source: "rule",
    description: "Status says the fix is not finished, but a Resolution Date is filled.",
  },
  month_mismatch: {
    label: "Month Mismatch",
    level: "warning",
    source: "rule",
    description: "Month column does not match the creation date.",
  },
  carry_forward_rule: {
    label: "Carry Forward Rule",
    level: "warning",
    source: "rule",
    description: "Carry Forward does not follow the SLA / CR rule.",
  },
  defect_type_mismatch: {
    label: "Defect Type Mismatch",
    level: "warning",
    source: "rule",
    description: "Defect Type does not fit the row: CR status vs 15_Change Request, or (after the AI review) the description and resolutions.",
  },
  sla_resolution: {
    label: "SLA Mismatch (Resolution)",
    level: "warning",
    source: "rule",
    description: "Resolution and response times computed from the dates do not agree with the SLA column (Within or Beyond).",
  },
  sla_response: {
    label: "SLA Mismatch (Response)",
    level: "warning",
    source: "rule",
    description: "Response time computed from the dates exceeds the target while SLA says Within.",
  },
  ai_severity: {
    label: "Severity Mismatch",
    level: "info",
    source: "ai",
    description: "AI thinks the Severity does not match the described impact.",
  },
  ai_immediate: {
    label: "Immediate Resolution Quality",
    level: "warning",
    source: "ai",
    description: "Immediate Resolution is weak, unrelated, or not a real resolution.",
  },
  ai_long_term: {
    label: "Long-Term Resolution Quality",
    level: "warning",
    source: "ai",
    description: "Long Term Resolution is weak, unrelated, or not a preventive action.",
  },
  ai_description: {
    label: "Unclear Description",
    level: "info",
    source: "ai",
    description: "Description is too general (or says nothing) to understand, reproduce or classify the defect.",
  },
  ai_coherence: {
    label: "Inconsistent Content",
    level: "warning",
    source: "ai",
    description: "Description, Immediate / Long Term Resolutions and Status contradict each other.",
  },
} as const satisfies Record<
  string,
  { label: string; level: WarningLevel; source: WarningSource; description: string }
>;

export type WarningType = keyof typeof WARNING_CATALOG;

export interface RowWarning {
  rowIndex: number;
  type: WarningType;
  columns: string[];
  message: string;
  /** Proposed new value for the first column in `columns`. */
  suggestion?: string;
  level: WarningLevel;
  /** AI could not decide; needs a human to look. */
  uncertain?: boolean;
  /** Found by the AI content review (a check can mix rule and AI findings). */
  byAI?: boolean;
}

export const LEVEL_ORDER: Record<WarningLevel, number> = {
  error: 0,
  warning: 1,
  info: 2,
};

export function makeWarning(
  type: WarningType,
  rowIndex: number,
  columns: string[],
  message: string,
  extra: Partial<Pick<RowWarning, "suggestion" | "level" | "uncertain" | "byAI">> = {}
): RowWarning {
  return {
    rowIndex,
    type,
    columns,
    message,
    level: extra.level ?? WARNING_CATALOG[type].level,
    ...(extra.suggestion ? { suggestion: extra.suggestion } : {}),
    ...(extra.uncertain ? { uncertain: true } : {}),
    ...(extra.byAI || WARNING_CATALOG[type].source === "ai" ? { byAI: true } : {}),
  };
}
