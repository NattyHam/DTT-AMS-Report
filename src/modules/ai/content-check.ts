/**
 * AI content check for each defect row (client-safe: no prompt text here).
 *
 * Rows are de-duplicated by content before they are sent, so identical
 * description/type/resolution combinations are checked once.
 */
import type { CSVRow } from "@/types/dataset";

import {
  COLUMNS,
  canonicalDefectType,
  type RootCauseGroupId,
} from "@/modules/domain/defect-domain";
import { makeWarning, type RowWarning } from "@/modules/data-quality/warnings";

export const RESOLUTION_VERDICTS = [
  "valid",
  "weak",
  "unrelated",
  "not_resolution",
  "pending",
] as const;
export type ResolutionVerdict = (typeof RESOLUTION_VERDICTS)[number];

export const TYPE_VERDICTS = ["match", "mismatch", "unclear"] as const;
export const SEVERITY_VERDICTS = ["match", "too_high", "too_low", "unclear"] as const;
export const DESCRIPTION_VERDICTS = ["clear", "vague", "unusable"] as const;
export const COHERENCE_VERDICTS = ["consistent", "inconsistent", "unclear"] as const;

export interface ContentCheckItem {
  id: string;
  description: string;
  defectType: string;
  severity: string;
  status: string;
  immediate: string;
  longTerm: string;
}

export interface ContentCheckResult {
  id: string;
  defectType: {
    verdict: (typeof TYPE_VERDICTS)[number];
    suggested: string | null;
    reason: string;
  };
  severity: {
    verdict: (typeof SEVERITY_VERDICTS)[number];
    suggested: string | null;
    reason: string;
  };
  immediate: { verdict: ResolutionVerdict; reason: string };
  longTerm: { verdict: ResolutionVerdict; reason: string };
  /** Is the description specific enough to understand and classify the defect? */
  description: { verdict: (typeof DESCRIPTION_VERDICTS)[number]; reason: string };
  /** Do description, resolutions and status tell one consistent story? */
  coherence: { verdict: (typeof COHERENCE_VERDICTS)[number]; reason: string };
  rootCause: RootCauseGroupId;
}

/** Max rows per AI call; keeps each request well under free-tier token limits. */
export const CONTENT_CHECK_BATCH_SIZE = 12;

/** Bump when the prompt or result shape changes, so old cached results are ignored. */
export const CONTENT_CHECK_VERSION = "v4";

const cell = (row: CSVRow, column: string) => (row[column] ?? "").trim();

/** FNV-1a hash, enough to key identical row contents. */
export function hashText(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

export function toContentCheckItem(row: CSVRow): ContentCheckItem {
  const fields = {
    description: cell(row, COLUMNS.description),
    defectType: cell(row, COLUMNS.defectType),
    severity: cell(row, COLUMNS.severity),
    status: cell(row, COLUMNS.status),
    immediate: cell(row, COLUMNS.immediate),
    longTerm: cell(row, COLUMNS.longTerm),
  };

  return { id: hashText(`${CONTENT_CHECK_VERSION}|${Object.values(fields).join("|")}`), ...fields };
}

/** The row cannot be judged without a description. */
export const canContentCheck = (item: ContentCheckItem) => item.description.length > 0;

const ISSUE_RESOLUTION: ResolutionVerdict[] = ["weak", "unrelated", "not_resolution"];

const RESOLUTION_TEXT: Record<ResolutionVerdict, string> = {
  valid: "",
  pending: "",
  weak: "Too vague to tell what was done.",
  unrelated: "Does not address the described problem.",
  not_resolution: "Not a real resolution for this field.",
};

/** Turn one AI result into warnings for the row it belongs to. */
export function contentCheckWarnings(
  rowIndex: number,
  item: ContentCheckItem,
  result: ContentCheckResult
): RowWarning[] {
  const warnings: RowWarning[] = [];

  const { defectType, severity, immediate, longTerm, description, coherence } = result;

  if (defectType.verdict === "mismatch") {
    const suggested = canonicalDefectType(defectType.suggested);
    warnings.push(
      makeWarning("defect_type_mismatch", rowIndex, [COLUMNS.defectType, COLUMNS.description],
        defectType.reason || `"${item.defectType}" does not fit the description and resolutions.`,
        { suggestion: suggested ?? undefined, byAI: true })
    );
  } else if (defectType.verdict === "unclear") {
    warnings.push(
      makeWarning("defect_type_mismatch", rowIndex, [COLUMNS.defectType],
        defectType.reason || "Description is too unclear to confirm the Defect Type.",
        { level: "info", uncertain: true, byAI: true })
    );
  }

  if (severity.verdict === "too_high" || severity.verdict === "too_low") {
    warnings.push(
      makeWarning("ai_severity", rowIndex, [COLUMNS.severity],
        `${severity.verdict === "too_high" ? "Possibly over-rated" : "Possibly under-rated"}: ${severity.reason || "impact in the description does not match the severity."}`,
        { suggestion: severity.suggested ?? undefined })
    );
  }

  ([
    ["ai_immediate", COLUMNS.immediate, immediate],
    ["ai_long_term", COLUMNS.longTerm, longTerm],
  ] as const).forEach(([type, column, check]) => {
    if (!ISSUE_RESOLUTION.includes(check.verdict)) return;
    warnings.push(
      makeWarning(type, rowIndex, [column],
        check.reason || RESOLUTION_TEXT[check.verdict],
        { level: check.verdict === "weak" ? "info" : "warning" })
    );
  });

  // Results cached before v4 have no description / coherence part.
  if (description && description.verdict !== "clear") {
    warnings.push(
      makeWarning("ai_description", rowIndex, [COLUMNS.description],
        description.reason ||
          (description.verdict === "unusable"
            ? "Description does not say what the problem is."
            : "Description is too general to reproduce or classify the defect."),
        { level: description.verdict === "unusable" ? "warning" : "info" })
    );
  }

  if (coherence?.verdict === "inconsistent") {
    // When both resolutions are already flagged, the contradiction mostly repeats them: keep it, but quieter.
    const repeats = ISSUE_RESOLUTION.includes(immediate.verdict) && ISSUE_RESOLUTION.includes(longTerm.verdict);
    warnings.push(
      makeWarning("ai_coherence", rowIndex, [COLUMNS.description, COLUMNS.immediate, COLUMNS.longTerm, COLUMNS.status],
        coherence.reason || "Description, resolutions and status contradict each other.",
        repeats ? { level: "info" } : {})
    );
  }

  return warnings;
}
