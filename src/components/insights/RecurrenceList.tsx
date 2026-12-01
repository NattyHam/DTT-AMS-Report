"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, Lightbulb, Loader2, Repeat, RotateCcw, Search, Sparkles, Wrench } from "lucide-react";

import { Badge, buttonClass, type BadgeTone } from "@/components/ui/badge";
import { Section } from "@/components/ui/section";
import { CHART_COLORS, STATUS_COLORS } from "@/config/chart-theme";
import { cn } from "@/lib/utils";
import type { RecurrenceInsight } from "@/modules/ai/insights";
import type { CountItem, RecurrenceAnalysis, RecurrenceGroup } from "@/modules/insights/recurrence";

const PRIORITY: Record<RecurrenceInsight["priority"], { tone: BadgeTone; label: string }> = {
  high: { tone: "error", label: "High Priority" },
  medium: { tone: "warning", label: "Medium Priority" },
  low: { tone: "neutral", label: "Low Priority" },
};

const KIND_LABEL: Record<RecurrenceInsight["kind"], string> = {
  defect: "Defect",
  request: "Repeated request",
  inquiry: "Repeated question",
};

const GRID = "grid-cols-[2.5rem_minmax(0,1fr)_6.5rem_7.5rem_8rem_5.5rem_1.25rem]";

const dm = (key: string | null) => (key ? key.split("-").reverse().slice(0, 2).join("/") : "-");
const dmy = (key: string | null) => (key ? key.split("-").reverse().join("/") : "-");

function Sparkline({ group, unit }: { group: RecurrenceGroup; unit: "month" | "week" }) {
  const max = Math.max(...group.timeline.map((t) => t.count), 1);
  return (
    <div className="flex h-6 items-end gap-[2px]" aria-label="Occurrences over time">
      {group.timeline.map((t) => (
        <div
          key={t.name}
          title={`${unit === "week" ? `Week of ${dmy(t.name)}` : t.name}: ${t.count}`}
          className="w-2.5 rounded-t-[2px]"
          style={{ height: `${Math.max(15, (t.count / max) * 100)}%`, backgroundColor: CHART_COLORS.primary }}
        />
      ))}
    </div>
  );
}

function MiniBar({ value, max, color }: { value: number; max: number; color: string }) {
  return (
    <div className="mt-1 h-1 w-full rounded-full bg-zinc-100">
      <div className="h-full rounded-full" style={{ width: `${(value / Math.max(max, 1)) * 100}%`, backgroundColor: color }} />
    </div>
  );
}

function Fact({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white px-3 py-2">
      <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="mt-0.5 text-sm font-semibold text-ink">{value}</p>
      {hint && <p className="truncate text-[11px] text-zinc-500" title={hint}>{hint}</p>}
    </div>
  );
}

function AnalysisCard({ icon, title, text, accent }: { icon: ReactNode; title: string; text: string; accent?: boolean }) {
  if (!text) return null;
  return (
    <div className={cn("rounded-lg border bg-white p-3", accent ? "border-brand-300 bg-brand-50/60" : "border-zinc-200")}>
      <p className={cn("flex items-center gap-1.5 text-xs font-semibold", accent ? "text-brand-800" : "text-zinc-700")}>
        <span className={cn("[&_svg]:size-3.5", accent ? "text-brand-600" : "text-zinc-400")}>{icon}</span>
        {title}
      </p>
      <p className="mt-1.5 text-sm leading-relaxed text-zinc-800">{text}</p>
    </div>
  );
}

function ResolutionList({ title, items }: { title: string; items: CountItem[] }) {
  const shown = items.slice(0, 3);
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-zinc-700">{title}</p>
      <ul className="space-y-1">
        {shown.map((item) => (
          <li key={item.name} className="flex items-start gap-2 text-[13px] leading-snug text-zinc-700">
            <span className="mt-px shrink-0 rounded bg-zinc-100 px-1.5 text-[11px] font-medium tabular-nums text-zinc-600">{item.count}×</span>
            <span>{item.name || "(empty)"}</span>
          </li>
        ))}
      </ul>
      {items.length > 3 && <p className="mt-1 text-[11px] text-zinc-400">+{items.length - 3} other wordings</p>}
    </div>
  );
}

export default function RecurrenceList({
  recurrence,
  insights,
  onAnalyze,
  runs = {},
}: {
  recurrence: RecurrenceAnalysis;
  insights: RecurrenceInsight[] | null;
  /** Analyse one group with AI on demand. */
  onAnalyze?: (groupId: string) => void;
  runs?: Record<string, { status: string; error: string | null }>;
}) {
  const [open, setOpen] = useState<string | null>(recurrence.groups[0]?.id ?? null);
  const [showAll, setShowAll] = useState(false);
  const byId = new Map((insights ?? []).map((i) => [i.id, i]));
  const visible = showAll ? recurrence.groups : recurrence.groups.slice(0, 8);
  const maxCount = Math.max(1, ...recurrence.groups.map((g) => g.count));

  return (
    <Section
      icon={<Repeat />}
      title="Recurring Defects"
      description="Ranked by impact: occurrences, repeats after a fix, Sev 1/2 and SLA misses. “After fix” = logged again after an earlier one in the group was resolved."
      footnote={`${recurrence.recurringRows.toLocaleString()} of ${recurrence.analyzedRows.toLocaleString()} non-CR rows are in a recurring group · ${recurrence.excludedCRs} CR rows excluded`}
      bodyClassName="p-0"
    >
      {recurrence.groups.length === 0 ? (
        <p className="p-5 text-sm text-zinc-500">No recurring defects found: every description is unique.</p>
      ) : (
        <div className="overflow-x-auto">
          <div className="min-w-[760px]">
            {/* Column headers */}
            <div className={cn("grid items-center gap-4 border-b border-zinc-200 px-5 py-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500", GRID)}>
              <span>#</span>
              <span>Recurring Pattern</span>
              <span>Occurrences</span>
              <span>Came Back After Fix</span>
              <span>Active Period</span>
              <span>Trend</span>
              <span />
            </div>

            <ul className="divide-y divide-zinc-200">
              {visible.map((group) => {
                const ai = byId.get(group.id);
                const isOpen = open === group.id;
                const fixShare = group.count ? group.recurredAfterFix / group.count : 0;

                return (
                  <li key={group.id} className={cn(isOpen && "bg-zinc-50/70")}>
                    <button
                      type="button"
                      onClick={() => setOpen(isOpen ? null : group.id)}
                      aria-expanded={isOpen}
                      className={cn("grid w-full items-center gap-4 px-5 py-3 text-left transition-colors hover:bg-zinc-50", GRID)}
                    >
                      <span className="flex size-7 items-center justify-center rounded-md bg-zinc-100 text-[11px] font-semibold text-zinc-600">
                        {group.id}
                      </span>

                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink" title={group.title}>{group.title}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          {group.defectTypes.slice(0, 1).map((t) => <Badge key={t.name}>{t.name}</Badge>)}
                          {ai && <Badge tone={PRIORITY[ai.priority].tone}>{PRIORITY[ai.priority].label}</Badge>}
                          {ai && ai.kind !== "defect" && <Badge tone="info">{KIND_LABEL[ai.kind]}</Badge>}
                        </div>
                      </div>

                      <div>
                        <p className="text-sm font-semibold tabular-nums text-ink">{group.count}×</p>
                        <MiniBar value={group.count} max={maxCount} color={CHART_COLORS.primary} />
                      </div>

                      <div>
                        <p className="text-sm tabular-nums text-ink">
                          <span className="font-semibold">{group.recurredAfterFix}</span>
                          <span className="text-zinc-500"> · {(fixShare * 100).toFixed(0)}%</span>
                        </p>
                        <MiniBar
                          value={group.recurredAfterFix}
                          max={group.count}
                          color={fixShare >= 0.5 ? STATUS_COLORS.critical : STATUS_COLORS.warning}
                        />
                      </div>

                      <div className="text-xs text-zinc-600">
                        <p className="tabular-nums">{dm(group.firstDate)} – {dm(group.lastDate)}</p>
                        <p className="text-zinc-400">{group.spanDays} days</p>
                      </div>

                      <Sparkline group={group} unit={recurrence.timelineUnit} />

                      <ChevronDown className={cn("size-4 text-zinc-400 transition-transform", isOpen && "rotate-180")} />
                    </button>

                    {isOpen && (
                      <div className="space-y-4 px-5 pb-5 pl-[4.25rem]">
                        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                          <Fact
                            label="Peak"
                            value={group.peakPeriod ? `${group.peakPeriod.count} issues` : "-"}
                            hint={group.peakPeriod ? (recurrence.timelineUnit === "week" ? `week of ${dmy(group.peakPeriod.name)}` : group.peakPeriod.name) : undefined}
                          />
                          <Fact label="Still Open" value={`${group.openCount} of ${group.count}`} />
                          <Fact label="Beyond SLA" value={`${group.beyondSlaCount} of ${group.count}`} />
                          <Fact
                            label="Most Affected"
                            value={group.companies[0]?.name ?? "-"}
                            hint={group.companies.slice(0, 3).map((c) => `${c.name} ${c.count}`).join(" · ")}
                          />
                        </div>

                        {ai ? (
                          <div className="grid gap-2 md:grid-cols-2">
                            <AnalysisCard icon={<Search />} title="Likely Cause" text={ai.likelyCause} />
                            <AnalysisCard icon={<Wrench />} title="How It Was Handled" text={ai.previousFix} />
                            <AnalysisCard icon={<RotateCcw />} title="Why It Came Back" text={ai.whyRecurred} />
                            <AnalysisCard icon={<Lightbulb />} title="Recommended Permanent Action" text={ai.recommendation} accent />
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-zinc-300 bg-white px-4 py-3">
                            <p className="text-sm text-zinc-500">
                              {runs[group.id]?.status === "error"
                                ? <span className="text-[#a3261d]">{runs[group.id]?.error}</span>
                                : "Not analysed yet. Get the likely cause, why the fix did not hold, and what to do."}
                            </p>
                            {onAnalyze && (
                              <button
                                type="button"
                                onClick={() => onAnalyze(group.id)}
                                disabled={runs[group.id]?.status === "running"}
                                className={buttonClass.primary}
                              >
                                {runs[group.id]?.status === "running" ? <Loader2 className="animate-spin" /> : <Sparkles />}
                                {runs[group.id]?.status === "running" ? "Analysing…" : runs[group.id]?.status === "error" ? "Try Again" : "Analyze with AI"}
                              </button>
                            )}
                          </div>
                        )}

                        <div className="grid gap-4 border-t border-zinc-200 pt-4 md:grid-cols-2">
                          <ResolutionList title="Immediate Resolutions Used" items={group.immediateResolutions} />
                          <ResolutionList title="Long-Term Resolutions Used" items={group.longTermResolutions} />
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            {recurrence.groups.length > 8 && (
              <button
                type="button"
                onClick={() => setShowAll(!showAll)}
                className="w-full border-t border-zinc-200 px-5 py-2.5 text-left text-xs font-medium text-brand-700 hover:bg-zinc-50"
              >
                {showAll ? "Show top 8 only" : `Show all ${recurrence.groups.length} groups`}
              </button>
            )}
          </div>
        </div>
      )}
    </Section>
  );
}
