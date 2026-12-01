/**
 * Dashboard AI insights (client-safe types + input builder).
 * The AI only receives aggregated statistics, never the raw rows.
 */
import type { CSVRow } from "@/types/dataset";

import {
  COLUMNS,
  isCRStatus,
  rootCauseLabel,
} from "@/modules/domain/defect-domain";
import type { RecurrenceAnalysis } from "@/modules/insights/recurrence";
import type { ContentCheckResult } from "./content-check";

export type InsightLanguage = "en" | "th";

export const INSIGHT_PRIORITIES = ["high", "medium", "low"] as const;
export const RECURRENCE_KINDS = ["defect", "request", "inquiry"] as const;
export const LESSON_STATUSES = ["missing", "partial", "in_place"] as const;

export interface RecurrenceInsight {
  id: string;
  kind: (typeof RECURRENCE_KINDS)[number];
  likelyCause: string;
  previousFix: string;
  whyRecurred: string;
  recommendation: string;
  priority: (typeof INSIGHT_PRIORITIES)[number];
}

export interface LessonLearned {
  lesson: string;
  action: string;
  owner: string;
  status: (typeof LESSON_STATUSES)[number];
  evidence: string;
}

export interface DashboardInsights {
  summary: string;
  keyFindings: string[];
  recurrences: RecurrenceInsight[];
  lessons: LessonLearned[];
  model: string;
  generatedAt: string;
}


const top = <T,>(items: T[], n: number) => items.slice(0, n);

/** Root-cause group per row, from the content check (if it has been run). */
export function rootCauseByRow(
  rowKeys: string[],
  results: Map<string, ContentCheckResult>
): (string | null)[] {
  return rowKeys.map((key) => results.get(key)?.rootCause ?? null);
}

export function buildInsightInput(
  rows: CSVRow[],
  recurrence: RecurrenceAnalysis,
  rowRootCauses: (string | null)[] | null,
  rowResolutionFlags: boolean[] | null,
  /** Which recurrence groups to send (e.g. the auto selection, or one group on demand). */
  groupIds: string[]
) {
  const nonCRIndexes = rows.flatMap((r, i) => (isCRStatus(r[COLUMNS.status]) ? [] : [i]));
  const nonCR = nonCRIndexes.map((i) => rows[i]);
  const beyond = nonCR.filter((r) => (r[COLUMNS.sla] ?? "").trim().toLowerCase() === "beyond").length;

  const rootCauseCounts = (indexes: number[]) => {
    if (!rowRootCauses) return undefined;
    const map = new Map<string, number>();
    indexes.forEach((i) => {
      const id = rowRootCauses[i];
      if (id) map.set(id, (map.get(id) ?? 0) + 1);
    });
    return [...map].sort((a, b) => b[1] - a[1]).map(([id, count]) => `${rootCauseLabel(id)}: ${count}`);
  };

  return {
    dataset: {
      totalRows: rows.length,
      nonCRRows: nonCR.length,
      beyondSla: beyond,
      recurringRows: recurrence.recurringRows,
      recurrenceGroups: recurrence.groups.length,
      rootCauseDistribution: rootCauseCounts(nonCRIndexes),
    },
    groups: recurrence.groups.filter((g) => groupIds.includes(g.id)).map((g) => ({
      id: g.id,
      pattern: g.title,
      occurrences: g.count,
      highSeverityOccurrences: g.highSeverity,
      recurredAfterEarlierFix: g.recurredAfterFix,
      period: `${g.firstDate} to ${g.lastDate}`,
      peak: g.peakPeriod ? `${g.peakPeriod.name} (${g.peakPeriod.count})` : null,
      companies: top(g.companies, 4).map((c) => `${c.name}: ${c.count}`),
      severities: g.severities.map((c) => `${c.name}: ${c.count}`),
      defectTypes: top(g.defectTypes, 3).map((c) => `${c.name}: ${c.count}`),
      stillOpen: g.openCount,
      beyondSla: g.beyondSlaCount,
      immediateResolutions: top(g.immediateResolutions, 3).map((c) => `${c.name} (x${c.count})`),
      longTermResolutions: top(g.longTermResolutions, 3).map((c) => `${c.name} (x${c.count})`),
      rootCauses: rootCauseCounts(g.rowIndexes),
      rowsWithQuestionableResolution: rowResolutionFlags
        ? g.rowIndexes.filter((i) => rowResolutionFlags[i]).length
        : undefined,
    })),
  };
}

export type InsightInput = ReturnType<typeof buildInsightInput>;
