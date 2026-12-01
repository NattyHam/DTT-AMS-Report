/** Root-cause group statistics from the AI content review (CR rows excluded). */
import type { CSVRow } from "@/types/dataset";

import type { ContentCheckItem, ContentCheckResult } from "@/modules/ai/content-check";
import {
  COLUMNS,
  ROOT_CAUSE_GROUPS,
  canonicalDefectType,
  isCRStatus,
  isClosedStatus,
  isRejectedStatus,
} from "@/modules/domain/defect-domain";

export interface RootCauseItem {
  id: string;
  name: string;
  hint: string;
  count: number;
  share: number;
  beyond: number;
  beyondShare: number;
  open: number;
  types: [string, number][];
}

export interface RootCauseSummary {
  items: RootCauseItem[];
  reviewed: number;
  eligible: number;
  top3: RootCauseItem[];
  top3Share: number;
  worstSla: RootCauseItem | undefined;
}

/**
 * @param include optional filter on row index (e.g. one company, one period).
 */
export function summarizeRootCauses(
  rows: CSVRow[],
  rowItems: ContentCheckItem[],
  results: Map<string, ContentCheckResult>,
  include: (rowIndex: number) => boolean = () => true
): RootCauseSummary {
  const groups = new Map<string, { count: number; beyond: number; open: number; types: Map<string, number> }>();
  let reviewed = 0;
  let eligible = 0;

  rows.forEach((row, i) => {
    const status = row[COLUMNS.status];
    if (!include(i) || isCRStatus(status)) return;
    eligible += 1;
    const result = results.get(rowItems[i]?.id);
    if (!result) return;
    reviewed += 1;

    const g = groups.get(result.rootCause) ?? { count: 0, beyond: 0, open: 0, types: new Map() };
    g.count += 1;
    if ((row[COLUMNS.sla] ?? "").trim().toLowerCase() === "beyond") g.beyond += 1;
    if (!isClosedStatus(status) && !isRejectedStatus(status)) g.open += 1;
    const type = canonicalDefectType(row[COLUMNS.defectType]) ?? "Unknown";
    g.types.set(type, (g.types.get(type) ?? 0) + 1);
    groups.set(result.rootCause, g);
  });

  const items = ROOT_CAUSE_GROUPS.filter((g) => groups.has(g.id))
    .map((g) => {
      const s = groups.get(g.id)!;
      return {
        id: g.id,
        name: g.label,
        hint: g.hint,
        count: s.count,
        share: reviewed ? (s.count / reviewed) * 100 : 0,
        beyond: s.beyond,
        beyondShare: s.count ? (s.beyond / s.count) * 100 : 0,
        open: s.open,
        types: [...s.types].sort((a, b) => b[1] - a[1]),
      };
    })
    .sort((a, b) => b.count - a.count);

  const top3 = items.slice(0, 3);
  return {
    items,
    reviewed,
    eligible,
    top3,
    top3Share: top3.reduce((sum, i) => sum + i.share, 0),
    worstSla: [...items].filter((i) => i.count >= 5).sort((a, b) => b.beyondShare - a.beyondShare)[0],
  };
}
