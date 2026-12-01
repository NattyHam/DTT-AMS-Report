/** Server-only: prompt and parsing for dashboard insights. */
import { asArray, asEnum, asRecord, asString as rawString } from "@/lib/ai/json";
import { ROOT_CAUSE_GROUPS } from "@/modules/domain/defect-domain";

/** Models sometimes write group ids ("requirement_gap"); show the readable label instead. */
const asString = (value: unknown) =>
  ROOT_CAUSE_GROUPS.reduce(
    (text, g) => text.split(g.id).join(g.label),
    rawString(value)
  );

import { ROOT_CAUSE_GUIDE } from "./definitions";
import {
  INSIGHT_PRIORITIES,
  LESSON_STATUSES,
  RECURRENCE_KINDS,
  type DashboardInsights,
  type InsightInput,
  type InsightLanguage,
} from "./insights";

/**
 * mode "full": summary, findings, every group, lessons (the main run).
 * mode "groups": only the recurrence entries for the groups sent (on-demand analysis of one group).
 */
export function buildInsightsSystemPrompt(language: InsightLanguage, mode: "full" | "groups" = "full"): string {
  const groupsOnly = mode === "groups";
  return `
You are an AMS (application support) service manager writing the analysis part of a monthly defect report
for an Archer GRC platform. You receive pre-computed statistics of recurring defect groups.
The numbers are correct: never recalculate or invent numbers, only interpret them.

${ROOT_CAUSE_GUIDE}

Write for business and IT managers: concrete, specific, no filler.
${language === "th"
    ? "Write every text value in Thai. Keep defect type names, system names and technical terms in English."
    : "Write every text value in English."}

Return JSON only, in this shape:
{
${groupsOnly ? "" : `  "summary": "2-3 sentences: overall health and the biggest recurring problem",
  "keyFindings": ["3-5 findings, each citing the numbers it is based on"],
`}  "recurrences": [
    {
      "id": "group id, e.g. R1",
      "kind": "defect" | "request" | "inquiry",
      "likelyCause": "why this keeps happening, based on pattern, types and root causes",
      "previousFix": "what the team did, summarised from the resolutions",
      "whyRecurred": "why those fixes did not stop it (e.g. only symptom fixed, long-term action generic or unrelated, no monitoring)",
      "recommendation": "the specific permanent action to take",
      "priority": "high" | "medium" | "low"
    }
  ]${groupsOnly ? "" : `,
  "lessons": [
    {
      "lesson": "lesson learned",
      "action": "next action",
      "owner": "who should do it (AMS team, business users, platform owner, source-system team...)",
      "status": "missing" | "partial" | "in_place",
      "evidence": "which long-term resolutions show it is (or is not) already in place"
    }
  ]`}
}

Rules:
- One "recurrences" entry for every group in the input, same id.
- kind: "request" when the group is users asking for changes or data maintenance, "inquiry" for how-to questions, otherwise "defect". For requests and inquiries, "whyRecurred" explains why the need keeps coming back (e.g. no self-service, missing training).
- priority high = many occurrences, recurring after earlier fixes, high severity or many beyond SLA.
- Refer to root cause groups by their label (e.g. "External System Dependency"), never by their id.
- When rootCauses are absent from the input, infer the likely cause from the pattern and say it is inferred.
${groupsOnly ? "" : "- 4-6 lessons. status \"missing\" when no long-term resolution in the input covers it."}
- If rowsWithQuestionableResolution is high, say that the recorded resolutions are unreliable for that group.
`.trim();
}

export function buildInsightsPrompt(input: InsightInput): string {
  return `Report statistics:\n${JSON.stringify(input)}`;
}

export function parseInsightsReply(
  reply: unknown,
  groupIds: string[],
  model: string
): DashboardInsights {
  const r = asRecord(reply);
  const known = new Set(groupIds);

  return {
    summary: asString(r.summary),
    keyFindings: asArray(r.keyFindings).map((f) => asString(f)).filter(Boolean),
    recurrences: asArray(r.recurrences)
      .map((raw) => {
        const g = asRecord(raw);
        return {
          id: asString(g.id),
          kind: asEnum(g.kind, RECURRENCE_KINDS, "defect"),
          likelyCause: asString(g.likelyCause),
          previousFix: asString(g.previousFix),
          whyRecurred: asString(g.whyRecurred),
          recommendation: asString(g.recommendation),
          priority: asEnum(g.priority, INSIGHT_PRIORITIES, "medium"),
        };
      })
      .filter((g) => known.has(g.id)),
    lessons: asArray(r.lessons)
      .map((raw) => {
        const l = asRecord(raw);
        return {
          lesson: asString(l.lesson),
          action: asString(l.action),
          owner: asString(l.owner),
          status: asEnum(l.status, LESSON_STATUSES, "missing"),
          evidence: asString(l.evidence),
        };
      })
      .filter((l) => l.lesson || l.action),
    model,
    generatedAt: new Date().toISOString(),
  };
}
