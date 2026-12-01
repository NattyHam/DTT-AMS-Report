"use client";

import { Loader2, RotateCw, Sparkles } from "lucide-react";

import { PageGroup, Section } from "@/components/ui/section";
import { StatTile } from "@/components/ui/stat-tile";
import { Tabs } from "@/components/ui/tabs";
import { useWorkspace } from "@/components/workspace/workspace-context";
import { selectGroupsForAI } from "@/modules/insights/recurrence";

import LessonsTable from "./LessonsTable";
import RecurrenceList from "./RecurrenceList";
import RootCauseBreakdown from "./RootCauseBreakdown";

export default function InsightsPage({ onOpenDataCheck }: { onOpenDataCheck: () => void }) {
  const {
    recurrence,
    insights,
    runInsights,
    insightLanguage,
    setInsightLanguage,
    check,
    analyzeGroup,
    groupRuns,
  } = useWorkspace();

  const running = insights.status === "running";
  const data = insights.data;
  const afterFix = recurrence.groups.reduce((s, g) => s + g.recurredAfterFix, 0);
  const top = recurrence.groups[0];
  const auto = selectGroupsForAI(recurrence.groups);
  const hasSummary = Boolean(data?.summary);
  const analysedIds = new Set((data?.recurrences ?? []).map((r) => r.id));
  const totalImpact = recurrence.groups.reduce((s, g) => s + g.impact, 0);
  const analysedImpact = recurrence.groups.filter((g) => analysedIds.has(g.id)).reduce((s, g) => s + g.impact, 0);

  return (
    <div className="space-y-6">
      <PageGroup title="Overview" description="Recurrence found in this report, and the AI summary">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Recurring Groups" value={recurrence.groups.length} hint="patterns seen 2+ times" />
        <StatTile
          label="Rows in Recurring Groups"
          value={recurrence.recurringRows}
          hint={`of ${recurrence.analyzedRows} non-CR rows`}
          tone={recurrence.recurringRows ? "warning" : "good"}
        />
        <StatTile label="Came Back After a Fix" value={afterFix} hint="logged after an earlier one was resolved" tone={afterFix ? "bad" : "good"} />
        <StatTile label="Largest Group" value={top ? `${top.count}×` : "-"} hint={top?.title.slice(0, 60)} />
      </div>

      <Section
        icon={<Sparkles className="size-4 text-brand-600" />}
        title="AI Analysis"
        description={`Analyses the ${auto.ids.length} most impactful groups (${(auto.share * 100).toFixed(0)}% of total impact); any other group can be analysed from its row below. Only aggregated numbers and resolution texts are sent.`}
        actions={
          <>
            <Tabs
              variant="pill"
              value={insightLanguage}
              onChange={setInsightLanguage}
              items={[{ value: "en", label: "English" }, { value: "th", label: "ไทย" }]}
            />
            <button
              type="button"
              onClick={runInsights}
              disabled={running || recurrence.groups.length === 0}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {running ? <Loader2 className="size-4 animate-spin" /> : hasSummary ? <RotateCw className="size-4" /> : <Sparkles className="size-4" />}
              {running ? "Analysing..." : hasSummary ? "Regenerate" : "Generate insights"}
            </button>
          </>
        }
      >
        {check.checked === 0 && (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            Tip: run the AI content review on the Data page first. The insights then use real root-cause
            groups and know which recorded resolutions are unreliable.{" "}
            <button type="button" onClick={onOpenDataCheck} className="font-medium underline">Open it</button>
          </p>
        )}

        {insights.status === "error" && (
          <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{insights.error}</p>
        )}

        {!hasSummary && !running && insights.status !== "error" && (
          <p className="text-sm text-zinc-500">
            Press Generate to get an executive summary, the cause of each recurring defect, why earlier
            fixes did not hold, and the lessons learned that are still missing.
          </p>
        )}

        {running && !hasSummary && (
          <div className="space-y-2">
            {[80, 95, 60].map((w) => (
              <div key={w} className="h-3 animate-pulse rounded bg-zinc-100" style={{ width: `${w}%` }} />
            ))}
          </div>
        )}

        {data && hasSummary && (
          <div className="space-y-4">
            <p className="text-[15px] leading-relaxed text-zinc-800">{data.summary}</p>
            {data.keyFindings.length > 0 && (
              <ul className="space-y-2">
                {data.keyFindings.map((f, i) => (
                  <li key={i} className="flex gap-3 text-sm text-zinc-700">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-500" />
                    {f}
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-zinc-400">
              Generated {new Date(data.generatedAt).toLocaleString()} · {data.model} · AI output, verify before sharing.
              {" "}AI analysis covers {analysedIds.size} of {recurrence.groups.length} groups ({totalImpact ? ((analysedImpact / totalImpact) * 100).toFixed(0) : 0}% of impact).
            </p>
          </div>
        )}
      </Section>

      </PageGroup>

      <PageGroup title="Patterns" description="Each recurring pattern, why it came back and what to do">
      <RecurrenceList recurrence={recurrence} insights={data?.recurrences ?? null} onAnalyze={analyzeGroup} runs={groupRuns} />

      </PageGroup>

      <PageGroup title="Root Causes & Actions" description="Underlying reasons and the lessons still missing">
      <RootCauseBreakdown onOpenDataCheck={onOpenDataCheck} />

      {data && data.lessons.length > 0 && <LessonsTable lessons={data.lessons} />}
      </PageGroup>
    </div>
  );
}
