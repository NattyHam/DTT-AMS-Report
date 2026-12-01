"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, ShieldCheck, Sparkles } from "lucide-react";

import { Badge, buttonClass, type BadgeTone } from "@/components/ui/badge";
import { Section } from "@/components/ui/section";
import { useWorkspace } from "@/components/workspace/workspace-context";
import { cn } from "@/lib/utils";
import {
  LEVEL_ORDER,
  WARNING_CATALOG,
  type WarningLevel,
  type WarningType,
} from "@/modules/data-quality/warnings";

export const LEVEL_TONE: Record<WarningLevel, BadgeTone> = {
  error: "error",
  warning: "warning",
  info: "info",
};

export const LEVEL_LABEL: Record<WarningLevel, string> = {
  error: "Error",
  warning: "Warning",
  info: "Info",
};

/** Failing checks first; passed checks fold into one line. */
export default function ChecksSummary({ onOpenPreview }: { onOpenPreview: () => void }) {
  const { issues } = useWorkspace();
  const [showPassed, setShowPassed] = useState(false);

  const { counts, aiCounts } = useMemo(() => {
    const map = new Map<WarningType, Set<number>>();
    const ai = new Map<WarningType, Set<number>>();
    issues.forEach((row) =>
      row.warnings.forEach((w) => {
        map.set(w.type, (map.get(w.type) ?? new Set()).add(row.rowIndex));
        if (w.byAI) ai.set(w.type, (ai.get(w.type) ?? new Set()).add(row.rowIndex));
      })
    );
    return { counts: map, aiCounts: ai };
  }, [issues]);

  const types = (Object.keys(WARNING_CATALOG) as WarningType[]).filter(
    (type) => WARNING_CATALOG[type].source !== "ai"
  );
  const rowsOf = (t: WarningType) => counts.get(t)?.size ?? 0;
  const failing = types
    .filter((t) => rowsOf(t) > 0)
    .sort((a, b) => LEVEL_ORDER[WARNING_CATALOG[a].level] - LEVEL_ORDER[WARNING_CATALOG[b].level] || rowsOf(b) - rowsOf(a));
  const passed = types.filter((t) => rowsOf(t) === 0);

  return (
    <Section
      icon={<ShieldCheck />}
      title="Data Checks"
      description={`${types.length} checks on allowed values, dates, SLA, Carry Forward and Defect Type logic. AI findings join in after the AI review.`}
      actions={<button type="button" onClick={onOpenPreview} className={buttonClass.secondary}>Review rows</button>}
      bodyClassName="p-0"
    >
      <ul className="divide-y divide-zinc-100">
        {failing.map((type) => {
          const info = WARNING_CATALOG[type];
          return (
            <li key={type} className="flex items-center gap-3 px-5 py-2.5">
              <Badge tone={LEVEL_TONE[info.level]} className="w-16 justify-center">{LEVEL_LABEL[info.level]}</Badge>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-medium text-ink">
                  {info.label}
                  {(aiCounts.get(type)?.size ?? 0) > 0 && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-ink px-1.5 py-px text-[10px] font-semibold text-white" title="Rows found by the AI content review">
                      <Sparkles className="size-2.5" /> {aiCounts.get(type)!.size} by AI
                    </span>
                  )}
                </p>
                <p className="truncate text-xs text-zinc-500" title={info.description}>{info.description}</p>
              </div>
              <span className="text-sm font-medium tabular-nums text-ink">
                {rowsOf(type).toLocaleString()} <span className="font-normal text-zinc-400">rows</span>
              </span>
            </li>
          );
        })}

        <li>
          <button
            type="button"
            onClick={() => setShowPassed(!showPassed)}
            className="flex w-full items-center gap-3 px-5 py-2.5 text-left hover:bg-zinc-50"
          >
            <CheckCircle2 className="size-4 text-brand-600" />
            <span className="flex-1 text-sm text-zinc-700">
              <span className="font-medium text-ink">{passed.length} checks passed</span>
              {failing.length === 0 && " · no problems found"}
            </span>
            <ChevronDown className={cn("size-4 text-zinc-400 transition-transform", showPassed && "rotate-180")} />
          </button>
          {showPassed && (
            <div className="flex flex-wrap gap-1.5 px-5 pb-3">
              {passed.map((t) => (
                <Badge key={t} tone="good" title={WARNING_CATALOG[t].description}>{WARNING_CATALOG[t].label}</Badge>
              ))}
            </div>
          )}
        </li>
      </ul>
    </Section>
  );
}
