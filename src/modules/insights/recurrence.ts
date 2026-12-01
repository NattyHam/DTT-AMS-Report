/**
 * Recurring defect detection (no AI).
 *
 * 1. Sentences that are appended to many different descriptions
 *    ("The team is reviewing logs...") are treated as boilerplate and ignored.
 * 2. Remaining words are compared with Jaccard similarity; rows above the
 *    threshold join the same group, in creation order.
 * 3. Each group with 2+ rows gets statistics the dashboard and the AI use.
 *
 * Change Requests (CR status) are excluded, matching the rest of the dashboard.
 */
import type { CSVRow } from "@/types/dataset";

import {
  COLUMNS,
  isCRStatus,
  isClosedStatus,
  isRejectedStatus,
  toSeverity,
} from "@/modules/domain/defect-domain";
import { parseDateTime, toDateKey } from "@/modules/domain/date-time";

export const SIMILARITY_THRESHOLD = 0.6;

/**
 * How much a recurring group matters: every occurrence counts once, and occurrences
 * that came back after a fix, were Sev 1/2, or missed SLA count extra.
 */
export function impactScore(g: { count: number; recurredAfterFix: number; highSeverity: number; beyondSlaCount: number; openCount: number }): number {
  return g.count + 0.5 * g.recurredAfterFix + 1.5 * g.highSeverity + 1.5 * g.beyondSlaCount + 0.5 * g.openCount;
}

/** Groups the AI analyses automatically: most impactful first, until ~80% of total impact, at most 10. */
export const AUTO_AI_SHARE = 0.8;
export const AUTO_AI_MAX = 10;

export function selectGroupsForAI(groups: { id: string; impact: number }[]): { ids: string[]; share: number } {
  const total = groups.reduce((s, g) => s + g.impact, 0);
  const ids: string[] = [];
  let covered = 0;
  for (const g of groups) {
    if (ids.length >= AUTO_AI_MAX || (total && covered / total >= AUTO_AI_SHARE)) break;
    ids.push(g.id);
    covered += g.impact;
  }
  return { ids, share: total ? covered / total : 0 };
}

export interface CountItem {
  name: string;
  count: number;
}

export interface RecurrenceGroup {
  id: string;
  title: string;
  rowIndexes: number[];
  count: number;
  firstDate: string | null;
  lastDate: string | null;
  spanDays: number;
  /** Count per "YYYY-MM" or per week ("YYYY-MM-DD" of Monday) when the data covers < 2 months. */
  timeline: CountItem[];
  peakPeriod: CountItem | null;
  companies: CountItem[];
  severities: CountItem[];
  defectTypes: CountItem[];
  openCount: number;
  beyondSlaCount: number;
  /** Rows created after an earlier row of the same group had already been resolved. */
  recurredAfterFix: number;
  /** Sev 1 + Sev 2 rows. */
  highSeverity: number;
  /** Weighted importance used to rank groups (see impactScore). */
  impact: number;
  immediateResolutions: CountItem[];
  longTermResolutions: CountItem[];
}

export interface RecurrenceAnalysis {
  groups: RecurrenceGroup[];
  analyzedRows: number;
  excludedCRs: number;
  recurringRows: number;
  timelineUnit: "month" | "week";
}

const STOPWORDS = new Set(
  "the and for are was were has have had not but with from this that into onto than then they them their there been being its our out off per via any all can cannot could should would will a an of to in on at by is it be as or".split(" ")
);

const sentences = (text: string) =>
  text.trim().split(/(?<=[.!?])\s+/).map((s) => s.trim().toLowerCase()).filter(Boolean);

function boilerplateSentences(descriptions: string[]): Set<string> {
  const followed = new Map<string, Set<string>>();
  const asFirst = new Map<string, number>();

  descriptions.forEach((d) => {
    const [first, ...rest] = sentences(d);
    if (!first) return;
    asFirst.set(first, (asFirst.get(first) ?? 0) + 1);
    rest.forEach((s) => followed.set(s, (followed.get(s) ?? new Set()).add(first)));
  });

  const result = new Set<string>();
  followed.forEach((firsts, sentence) => {
    if (firsts.size >= 3 && (asFirst.get(sentence) ?? 0) <= firsts.size * 0.2) {
      result.add(sentence);
    }
  });
  return result;
}

function tokens(text: string, boilerplate: Set<string>): Set<string> {
  const kept = sentences(text).filter((s) => !boilerplate.has(s)).join(" ");
  return new Set(
    kept.replace(/[^a-z0-9฀-๿\s]/g, " ").split(/\s+/)
      .filter((w) => w.length >= 3 && !STOPWORDS.has(w))
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  a.forEach((w) => { if (b.has(w)) shared += 1; });
  return shared / (a.size + b.size - shared);
}

function countBy(values: string[]): CountItem[] {
  const map = new Map<string, number>();
  values.filter(Boolean).forEach((v) => map.set(v, (map.get(v) ?? 0) + 1));
  return [...map].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}

const mondayKey = (d: Date) => {
  const m = new Date(d);
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return toDateKey(m);
};

export function analyzeRecurrence(rows: CSVRow[]): RecurrenceAnalysis {
  const cell = (row: CSVRow, column: string) => (row[column] ?? "").trim();

  const candidates = rows
    .map((row, rowIndex) => ({ row, rowIndex, created: parseDateTime(row[COLUMNS.creation]) }))
    .filter(({ row }) => !isCRStatus(row[COLUMNS.status]) && cell(row, COLUMNS.description));

  const boilerplate = boilerplateSentences(candidates.map((c) => cell(c.row, COLUMNS.description)));

  // Creation order, so "recurred after fix" can look back in time.
  candidates.sort((a, b) => (a.created?.getTime() ?? 0) - (b.created?.getTime() ?? 0));

  const clusters: { tokens: Set<string>; members: typeof candidates }[] = [];

  candidates.forEach((candidate) => {
    const t = tokens(cell(candidate.row, COLUMNS.description), boilerplate);
    let best: (typeof clusters)[number] | null = null;
    let bestScore = SIMILARITY_THRESHOLD;

    clusters.forEach((cluster) => {
      const score = jaccard(t, cluster.tokens);
      if (score >= bestScore) { best = cluster; bestScore = score; }
    });

    if (best) (best as (typeof clusters)[number]).members.push(candidate);
    else clusters.push({ tokens: t, members: [candidate] });
  });

  const dates = candidates.map((c) => c.created).filter((d): d is Date => d !== null);
  const rangeDays = dates.length
    ? (Math.max(...dates.map(Number)) - Math.min(...dates.map(Number))) / 86_400_000
    : 0;
  const timelineUnit = rangeDays < 62 ? "week" : "month";
  const periodKey = (d: Date) => (timelineUnit === "week" ? mondayKey(d) : toDateKey(d).slice(0, 7));

  const groups = clusters
    .filter((c) => c.members.length >= 2)
    .map((cluster) => {
      const members = cluster.members;
      const created = members.map((m) => m.created).filter((d): d is Date => d !== null);

      // A row "recurred after fix" when an earlier member was resolved before it was created.
      let recurredAfterFix = 0;
      members.forEach((member, i) => {
        if (!member.created) return;
        const fixedBefore = members.slice(0, i).some((prev) => {
          const resolved = parseDateTime(prev.row[COLUMNS.resolutionDate]);
          return resolved !== null && resolved <= member.created!;
        });
        if (fixedBefore) recurredAfterFix += 1;
      });

      const timeline = countBy(created.map(periodKey)).sort((a, b) => a.name.localeCompare(b.name));
      const first = created[0] ?? null;
      const last = created[created.length - 1] ?? null;

      // Title: the most common description without its boilerplate sentences.
      const titles = countBy(members.map((m) =>
        sentences(cell(m.row, COLUMNS.description))
          .filter((s) => !boilerplate.has(s))
          .join(" ")
      ));
      const original = members.find((m) =>
        cell(m.row, COLUMNS.description).toLowerCase().startsWith(titles[0]?.name ?? "")
      );
      const title = original
        ? cell(original.row, COLUMNS.description).slice(0, titles[0]?.name.length ?? 200)
        : titles[0]?.name ?? "";

      return {
        id: "",
        title,
        rowIndexes: members.map((m) => m.rowIndex),
        count: members.length,
        firstDate: first ? toDateKey(first) : null,
        lastDate: last ? toDateKey(last) : null,
        spanDays: first && last ? Math.round((last.getTime() - first.getTime()) / 86_400_000) : 0,
        timeline,
        peakPeriod: [...timeline].sort((a, b) => b.count - a.count)[0] ?? null,
        companies: countBy(members.map((m) => cell(m.row, COLUMNS.company))),
        severities: countBy(members.map((m) => cell(m.row, COLUMNS.severity))),
        defectTypes: countBy(members.map((m) => cell(m.row, COLUMNS.defectType))),
        openCount: members.filter((m) =>
          !isClosedStatus(m.row[COLUMNS.status]) && !isRejectedStatus(m.row[COLUMNS.status])
        ).length,
        beyondSlaCount: members.filter((m) => cell(m.row, COLUMNS.sla).toLowerCase() === "beyond").length,
        recurredAfterFix,
        highSeverity: members.filter((m) => {
          const sev = toSeverity(m.row[COLUMNS.severity]);
          return sev === "Sev 1" || sev === "Sev 2";
        }).length,
        impact: 0,
        immediateResolutions: countBy(members.map((m) => cell(m.row, COLUMNS.immediate))),
        longTermResolutions: countBy(members.map((m) => cell(m.row, COLUMNS.longTerm))),
      };
    })
    .map((group) => ({ ...group, impact: impactScore(group) }))
    .sort((a, b) => b.impact - a.impact || b.count - a.count)
    .map((group, i) => ({ ...group, id: `R${i + 1}` }));

  return {
    groups,
    analyzedRows: candidates.length,
    excludedCRs: rows.filter((r) => isCRStatus(r[COLUMNS.status])).length,
    recurringRows: groups.reduce((sum, g) => sum + g.count, 0),
    timelineUnit,
  };
}
