"use client";

import { useMemo } from "react";
import { GitBranch, Sparkles } from "lucide-react";

import { Badge, buttonClass } from "@/components/ui/badge";
import { Section } from "@/components/ui/section";
import { useWorkspace } from "@/components/workspace/workspace-context";
import { CHART_COLORS, STATUS_COLORS } from "@/config/chart-theme";
import { cn } from "@/lib/utils";
import { summarizeRootCauses } from "@/modules/insights/root-causes";

const GRID = "grid-cols-[minmax(0,1.4fr)_minmax(9rem,1fr)_6.5rem_5.5rem_minmax(0,1.3fr)]";

export default function RootCauseBreakdown({ onOpenDataCheck }: { onOpenDataCheck: () => void }) {
  const { statRows, statItems, checkResults, check } = useWorkspace();

  const data = useMemo(() => summarizeRootCauses(statRows, statItems, checkResults), [statRows, statItems, checkResults]);

  const maxCount = Math.max(1, ...data.items.map((i) => i.count));

  return (
    <Section
      icon={<GitBranch />}
      title="Defects by Root-Cause Group"
      description="The underlying reason each defect happened, classified by the AI content review. This is not the same as Defect Type."
      footnote={data.reviewed > 0 ? `${data.reviewed.toLocaleString()} of ${data.eligible.toLocaleString()} non-CR rows classified by AI · verify before reporting` : undefined}
      bodyClassName={data.reviewed > 0 ? "p-0" : undefined}
    >
      {data.reviewed === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-6 py-8 text-center">
          <Sparkles className="size-5 text-brand-600" />
          <p className="max-w-md text-sm text-zinc-600">
            Root-cause groups come from the AI content review on the Data page. Run it once and this
            breakdown fills in automatically.
          </p>
          <button type="button" onClick={onOpenDataCheck} className={buttonClass.primary}>
            {check.status === "running" ? "Review in progress — view" : "Go to AI content review"}
          </button>
        </div>
      ) : (
        <>
          {/* Key takeaways */}
          <div className="grid gap-px border-b border-zinc-200 bg-zinc-200 sm:grid-cols-3">
            <div className="bg-white px-5 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Biggest Cause</p>
              <p className="mt-0.5 text-sm font-semibold text-ink">{data.items[0]?.name}</p>
              <p className="text-xs text-zinc-500">{data.items[0]?.count} defects · {data.items[0]?.share.toFixed(0)}%</p>
            </div>
            <div className="bg-white px-5 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Top 3 Causes</p>
              <p className="mt-0.5 text-sm font-semibold text-ink">{data.top3Share.toFixed(0)}% of all defects</p>
              <p className="truncate text-xs text-zinc-500">{data.top3.map((t) => t.name).join(" · ")}</p>
            </div>
            <div className="bg-white px-5 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Most Often Beyond SLA</p>
              <p className="mt-0.5 text-sm font-semibold text-ink">{data.worstSla?.name ?? "-"}</p>
              <p className="text-xs text-zinc-500">
                {data.worstSla ? `${data.worstSla.beyondShare.toFixed(0)}% of its defects missed SLA` : "not enough data"}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[780px]">
              <div className={cn("grid items-center gap-4 border-b border-zinc-200 px-5 py-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500", GRID)}>
                <span>Root-Cause Group</span>
                <span>Defects</span>
                <span>Beyond SLA</span>
                <span>Still Open</span>
                <span>Main Defect Types</span>
              </div>

              <ul className="divide-y divide-zinc-100">
                {data.items.map((item, index) => (
                  <li key={item.id} className={cn("grid items-center gap-4 px-5 py-2.5 hover:bg-zinc-50", GRID)}>
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 text-sm font-medium text-ink">
                        <span className="w-4 text-right text-xs tabular-nums text-zinc-400">{index + 1}</span>
                        {item.name}
                      </p>
                      <p className="truncate pl-6 text-xs text-zinc-500" title={item.hint}>{item.hint}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="h-2 flex-1 rounded-full bg-zinc-100">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${(item.count / maxCount) * 100}%`, backgroundColor: CHART_COLORS.primary }}
                        />
                      </div>
                      <span className="w-16 text-right text-xs tabular-nums">
                        <span className="font-semibold text-ink">{item.count}</span>
                        <span className="text-zinc-500"> · {item.share.toFixed(0)}%</span>
                      </span>
                    </div>

                    <div className="text-xs tabular-nums">
                      <span className="font-semibold text-ink">{item.beyond}</span>
                      <span
                        className="ml-1 font-medium"
                        style={{ color: item.beyondShare >= 25 ? STATUS_COLORS.critical : item.beyondShare >= 10 ? "#b87503" : "#71717a" }}
                      >
                        ({item.beyondShare.toFixed(0)}%)
                      </span>
                    </div>

                    <span className="text-xs font-semibold tabular-nums text-ink">{item.open}</span>

                    <div className="flex min-w-0 flex-wrap gap-1">
                      {item.types.slice(0, 2).map(([type, n]) => (
                        <Badge key={type} title={type}>
                          <span className="max-w-40 truncate">{type}</span>
                          <span className="tabular-nums opacity-60">{n}</span>
                        </Badge>
                      ))}
                      {item.types.length > 2 && (
                        <span className="text-[11px] text-zinc-400" title={item.types.slice(2).map(([t, n]) => `${t} (${n})`).join("\n")}>
                          +{item.types.length - 2}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </>
      )}
    </Section>
  );
}
