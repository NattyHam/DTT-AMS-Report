/**
 * Business vocabulary of the AMS defect report.
 * Every rule check and AI prompt reads from here, so a definition changes in one place.
 */

import { MONTH_NAMES } from "./date-time";

export const COLUMNS = {
  trackingId: "Tracking ID",
  creation: "Creation Date/Time",
  month: "Month",
  raisedBy: "Defect Raised by",
  description: "Defect Description",
  company: "Company",
  severity: "Severity",
  ageing: "Defect Ageing",
  status: "Status",
  assignment: "AMS Assignment Date",
  respond: "Respond Data/Time",
  immediate: "Immediate Resolutions",
  longTerm: "Long Term Resolutions",
  resolutionDate: "Resolution Date",
  defectType: "Defect Type",
  sla: "SLA",
  carryForward: "Carry Forward",
} as const;

/* ---------- Severity ---------- */

export const SEVERITIES = [
  "Sev 1",
  "Sev 2",
  "Sev 3 - High",
  "Sev 3 - Medium",
  "Sev 4",
] as const;

export type Severity = (typeof SEVERITIES)[number];

/**
 * SLA targets.
 * Sev 1 is measured in clock hours; the rest in business time
 * (09:00-18:00 Thailand time, Mon-Fri, 9 business hours per day).
 */
export const SLA_TARGETS: Record<
  Severity,
  {
    responseLabel: string;
    resolutionLabel: string;
    clockHours: boolean;
    responseHours: number;
    resolutionBusinessDays: number;
  }
> = {
  "Sev 1": {
    responseLabel: "2 hours",
    resolutionLabel: "6 hours to restore service or provide workaround",
    clockHours: true,
    responseHours: 2,
    resolutionBusinessDays: 1,
  },
  "Sev 2": {
    responseLabel: "4 business hours",
    resolutionLabel: "2 business days",
    clockHours: false,
    responseHours: 4,
    resolutionBusinessDays: 2,
  },
  "Sev 3 - High": {
    responseLabel: "6 business hours",
    resolutionLabel: "4 business days",
    clockHours: false,
    responseHours: 6,
    resolutionBusinessDays: 4,
  },
  "Sev 3 - Medium": {
    responseLabel: "1 business day",
    resolutionLabel: "6 business days",
    clockHours: false,
    responseHours: 9,
    resolutionBusinessDays: 6,
  },
  "Sev 4": {
    responseLabel: "1 business day",
    resolutionLabel: "Next planned batch maintenance (≤15 business days)",
    clockHours: false,
    responseHours: 9,
    resolutionBusinessDays: 15,
  },
};

export function toSeverity(value: string | null | undefined): Severity | null {
  const text = (value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  return SEVERITIES.find((s) => s.toLowerCase() === text) ?? null;
}

/* ---------- Status ---------- */

export const STATUSES = [
  "02_Issue_Assigned - Pending Resolution",
  "03_Issue_Pending - Functional Team Review",
  "04_Issue_Fixed - Ready for Retest",
  "05_Issue_Pending User Clarification",
  "07_Issue_Closed",
  "08_Issue_Rejected",
  "14_CR_Pending Develop",
  "16_CR_Pending Deployment",
  "19_Issue_Pending Review",
  "20_Issue_Pending Deployment",
] as const;

const statusCode = (value: string | null | undefined) =>
  (value ?? "").trim().match(/^(\d+)/)?.[1] ?? null;

export function isKnownStatus(value: string | null | undefined): boolean {
  const code = statusCode(value);
  return code !== null && STATUSES.some((s) => statusCode(s) === code);
}

/** CR is decided by Status only (business rule confirmed by the report owner). */
export function isCRStatus(value: string | null | undefined): boolean {
  return /^\s*\d*_?CR_/i.test(value ?? "");
}

export function isClosedStatus(value: string | null | undefined): boolean {
  return statusCode(value) === "07";
}

export function isRejectedStatus(value: string | null | undefined): boolean {
  return statusCode(value) === "08";
}

/**
 * Issue statuses where the fix is not finished, so there is no Resolution Date yet.
 * (04 Fixed - Ready for Retest and 08 Rejected do carry a date; CRs are handled separately.)
 */
const OPEN_STATUS_CODES = new Set(["02", "03", "05", "19", "20"]);

export function isOpenStatus(value: string | null | undefined): boolean {
  const code = statusCode(value);
  return code !== null && OPEN_STATUS_CODES.has(code) && !isCRStatus(value);
}

/** Columns that hold a date (with or without a time). */
export const DATE_COLUMNS: readonly string[] = [
  COLUMNS.creation,
  COLUMNS.assignment,
  COLUMNS.respond,
  COLUMNS.resolutionDate,
];

/* ---------- Defect Type ---------- */

export const DEFECT_TYPES = [
  "01_Code/Enhancement",
  "02_Configuration",
  "03_UI Improvement",
  "04_Security/Authorization",
  "05_User Inquiry",
  "06_Data Migration Issues",
  "07_System Interface",
  "08_Platform Limitation",
  "09_Duplicate Defect",
  "10_New Requirement",
  "11_Email Notification",
  "12_Data Issue",
  "13_Master Data Maintenance",
  "14_User's Request",
  "15_Change Request",
  "16_Users Access Issue",
  "17_Data Feed Fault Internal",
  "18_Data Feed Fault External",
] as const;

/** "04_Security/ Authorization", "4 Security", "18 Data Feed..." -> 4 / 18. */
export function defectTypeNumber(value: string | null | undefined): number | null {
  const match = (value ?? "").trim().match(/^(\d{1,2})(?!\d)/);
  if (!match) return null;
  const n = Number(match[1]);
  return n >= 1 && n <= DEFECT_TYPES.length ? n : null;
}

/** Canonical label for any spelling of a defect type, or null when unknown. */
export function canonicalDefectType(value: string | null | undefined): string | null {
  const n = defectTypeNumber(value);
  if (n !== null) return DEFECT_TYPES[n - 1];

  const loose = (s: string) => s.toLowerCase().replace(/^\d+[_\s]*/, "").replace(/[^a-z]/g, "");
  const target = loose(value ?? "");
  return target ? DEFECT_TYPES.find((t) => loose(t) === target) ?? null : null;
}

export const sameDefectType = (a: string | null, b: string | null) =>
  a !== null && b !== null && canonicalDefectType(a) === canonicalDefectType(b);

/* ---------- Allowed values per column ---------- */

/** The official spelling of every value a column may hold (used for suggestions and casing checks). */
export const ALLOWED_VALUES: Record<string, readonly string[]> = {
  [COLUMNS.severity]: SEVERITIES,
  [COLUMNS.status]: STATUSES,
  [COLUMNS.defectType]: DEFECT_TYPES,
  [COLUMNS.sla]: ["Within", "Beyond"],
  [COLUMNS.carryForward]: ["Closed", "Carry Forward"],
  [COLUMNS.month]: MONTH_NAMES,
};

/* ---------- Root cause groups (used by AI + dashboard) ---------- */

export const ROOT_CAUSE_GROUPS = [
  { id: "requirement_gap", label: "Requirement / Design Gap", hint: "need was not specified, designed or delivered; new or changed requirement" },
  { id: "configuration_error", label: "Configuration / Setup Error", hint: "settings, rules, workflow or layout configured wrongly or incompletely" },
  { id: "code_defect", label: "Code / Logic Defect", hint: "custom code, calculation or logic behaves wrongly" },
  { id: "data_error", label: "Data Entry / Source Data Error", hint: "wrong, missing or duplicated data entered by users or received from source" },
  { id: "migration_mapping", label: "Migration / Mapping Error", hint: "historical data migrated or mapped incorrectly" },
  { id: "external_dependency", label: "External System Dependency", hint: "source or connected system (ServiceNow, Jira, Sentinel...) failed or changed" },
  { id: "access_management", label: "Access / Credential Management", hint: "role assignment, token, password or certificate expiry, SSO" },
  { id: "monitoring_gap", label: "Missing Monitoring / Alerting", hint: "job, feed or notification failed and nobody was alerted" },
  { id: "user_knowledge", label: "User Knowledge / Training Gap", hint: "how-to question or misuse caused by lack of guidance" },
  { id: "platform_constraint", label: "Platform Constraint", hint: "the platform cannot do it by design" },
  { id: "process_gap", label: "Process / Operational Gap", hint: "manual step missed, no change control, unclear ownership" },
  { id: "unknown", label: "Unknown / Insufficient Information", hint: "description and resolutions do not reveal the cause" },
] as const;

export type RootCauseGroupId = (typeof ROOT_CAUSE_GROUPS)[number]["id"];

export const ROOT_CAUSE_IDS = ROOT_CAUSE_GROUPS.map((g) => g.id) as RootCauseGroupId[];

export const rootCauseLabel = (id: string) =>
  ROOT_CAUSE_GROUPS.find((g) => g.id === id)?.label ?? id;
