"use client";

import { Fragment, type ReactNode } from "react";

import MonthlyComparison from "@/components/dashboard/MonthlyComparison";
import type { ContentCheckItem, ContentCheckResult } from "@/modules/ai/content-check";
import type { DashboardInsights } from "@/modules/ai/insights";
import { describePeriod } from "@/modules/dashboard/period/period-analysis";
import { buildScope, companiesIn, companyOf, type Scope } from "@/modules/dashboard/stats-scope";
import type { RowIssues } from "@/modules/data-quality/detect-issues";
import { WARNING_CATALOG, type WarningType } from "@/modules/data-quality/warnings";
import { analyzeRecurrence, type RecurrenceAnalysis } from "@/modules/insights/recurrence";
import { summarizeRootCauses } from "@/modules/insights/root-causes";
import type { CSVRow } from "@/types/dataset";

import {
  BacklogBlock,
  Block,
  ClosedVsCarryBlock,
  CompanySeverityBlock,
  DefectTypesBlock,
  IssueStatusBlock,
  IssuesByCompanyBlock,
  KpiGrid,
  LessonsBlock,
  RecurrenceCards,
  RootCauseTable,
  SectionTitle,
  SeverityMixBlock,
  SlaBySeverityBlock,
  StatTables,
  TimelinessBlock,
  TrendBlock,
} from "./report-blocks";
import type { ReportConfig } from "./report-types";

export interface ReportData {
  rows: CSVRow[];
  fileName: string;
  config: ReportConfig;
  meta: { title: string; preparedBy: string; notes: string };
  insights: DashboardInsights | null;
  rowItems: ContentCheckItem[];
  checkResults: Map<string, ContentCheckResult>;
  /** Warnings of every loaded row, by row index (not indexes into `rows`). */
  issues: Map<number, RowIssues>;
  /** Rows the warnings were counted over (all loaded rows, including carried-over copies). */
  qualityRowCount: number;
  recurrence: RecurrenceAnalysis;
  reviewed: { checked: number; total: number };
}

interface PageSpec {
  chapter: string;
  /** First page of a chapter gets the chapter banner. */
  chapterStart?: { number: number; title: string; subtitle: string };
  body: ReactNode;
}

const chunk = <T,>(items: T[], size: number) =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, i * size + size));

const TwoCols = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-3">{children}</div>;

/** Pages shared by the overall chapter and each company chapter. */
function statisticPages(chapter: string, scope: Scope, company: string | null, config: ReportConfig): PageSpec[] {
  const { scoped: a, all } = scope;
  const hl = company ?? undefined;
  const pages: PageSpec[] = [];

  pages.push({
    chapter,
    body: (
      <>
        <SectionTitle title="Key Figures" subtitle={company ? "Benchmarked against all companies" : "All companies"} />
        <KpiGrid scope={scope} benchmark={!!company} />
        <TrendBlock a={a} />
        <TwoCols>
          <SeverityMixBlock a={a} />
          <SlaBySeverityBlock a={a} />
        </TwoCols>
      </>
    ),
  });

  if (!config.sections.statistics) return pages;

  pages.push({
    chapter,
    body: (
      <>
        <SectionTitle title="SLA & Closure" />
        <TwoCols>
          <ClosedVsCarryBlock a={a} all={all} by="company" highlight={hl} />
          <ClosedVsCarryBlock a={a} all={all} by="severity" />
        </TwoCols>
        <TimelinessBlock a={a} />
        <BacklogBlock a={a} />
      </>
    ),
  });

  pages.push({
    chapter,
    body: (
      <>
        <SectionTitle title="Breakdown" />
        <ClosedVsCarryBlock a={a} all={all} by="defectType" />
        <TwoCols>
          <IssueStatusBlock a={a} />
          <IssuesByCompanyBlock all={all} highlight={hl} />
        </TwoCols>
      </>
    ),
  });

  pages.push({
    chapter,
    body: (
      <>
        <SectionTitle title="Breakdown (continued)" />
        <DefectTypesBlock a={a} />
        <CompanySeverityBlock all={all} highlight={hl} />
      </>
    ),
  });

  return pages;
}

function tablePages(chapter: string, scope: Scope, company: string | null): PageSpec[] {
  const a = scope.scoped;
  return [
    {
      chapter,
      body: (
        <>
          <SectionTitle title="Statistic Tables" subtitle="Excluding Change Requests" />
          <StatTables a={a} which={company ? ["sla", "severity"] : ["sla", "severity", "company"]} />
        </>
      ),
    },
    {
      chapter,
      body: (
        <>
          <SectionTitle title="Statistic Tables (continued)" />
          <StatTables a={a} which={company ? ["defectType"] : ["companySeverity", "defectType"]} />
        </>
      ),
    },
  ];
}

export function buildPages(data: ReportData): PageSpec[] {
  const { rows, config, insights: ai, rowItems, checkResults } = data;
  const period = config.period;
  const periodLabel = describePeriod(period);
  const overall = buildScope(rows, period, null);
  const inPeriod = new Set(overall.periodRows);
  const companies =
    config.scope === "all" ? companiesIn(overall.periodRows).map(([c]) => c) : config.scope === "company" && config.company ? [config.company] : [];

  const pages: PageSpec[] = [];
  let chapterNo = 0;
  const startChapter = (list: PageSpec[], title: string, subtitle: string) => {
    if (list.length === 0) return;
    chapterNo += 1;
    list[0] = { ...list[0], chapterStart: { number: chapterNo, title, subtitle } };
    pages.push(...list);
  };

  /* Overall chapter */
  if (config.scope !== "company") {
    const list = [...statisticPages("Overall", overall, null, config)];
    if (config.sections.tables) list.push(...tablePages("Overall", overall, null));
    if (config.sections.monthly && overall.monthly.length > 1) {
      list.push({
        chapter: "Overall",
        body: (
          <>
            <SectionTitle title="Monthly Comparison" subtitle={`${overall.monthly.length} months · all companies`} />
            <MonthlyComparison months={overall.monthly} selected={overall.focusMonth} scopeLabel="All companies" layout="report" />
          </>
        ),
      });
    }
    startChapter(list, "Overall", `All companies · ${periodLabel}`);
  }

  /* AI insights chapter (dataset-wide) */
  if (config.sections.insights && config.scope !== "company") {
    // With AI: every group the AI analysed (auto + on demand), in impact order. Without: the top 8 by impact.
    const analysed = new Set((ai?.recurrences ?? []).map((r) => r.id));
    const all = data.recurrence.groups;
    const groups = analysed.size ? all.filter((g) => analysed.has(g.id)) : all.slice(0, 8);
    const totalImpact = all.reduce((s, g) => s + g.impact, 0);
    const shownImpact = groups.reduce((s, g) => s + g.impact, 0);
    const coverage = `${groups.length} of ${all.length} groups · ${totalImpact ? ((shownImpact / totalImpact) * 100).toFixed(0) : 0}% of total impact · ranked by impact`;
    const perPage = analysed.size ? 4 : 8;
    const list: PageSpec[] = chunk(groups, perPage).map((part, i) => ({
      chapter: "AI Insights",
      body: (
        <>
          <SectionTitle title={i === 0 ? "Recurring Defects" : "Recurring Defects (continued)"} subtitle={coverage} />
          {i === 0 && !analysed.size && <p className="text-[11px] text-zinc-500">AI insights were not generated; recurrence statistics only.</p>}
          <RecurrenceCards groups={part} insights={ai?.recurrences ?? null} />
        </>
      ),
    }));
    list.push({
      chapter: "AI Insights",
      body: (
        <>
          <SectionTitle title="Root Causes & Lessons" />
          <Block title="Defects by Root-Cause Group" note={`${periodLabel} · classified by the AI content review`}>
            <RootCauseTable summary={summarizeRootCauses(rows, rowItems, checkResults, (i) => inPeriod.has(rows[i]))} />
          </Block>
          {ai && ai.lessons.length > 0 && <LessonsBlock lessons={ai.lessons} />}
        </>
      ),
    });
    startChapter(list, "AI Insights", ai ? `Generated ${new Date(ai.generatedAt).toLocaleDateString("en-GB")} · ${ai.model} · AI output, review before sharing` : "Recurrence statistics");
  }

  /* One chapter per company */
  companies.forEach((company) => {
    const scope = buildScope(rows, period, company);
    const chapter = company;
    const list = [...statisticPages(chapter, scope, company, config)];
    if (config.sections.tables) list.push(...tablePages(chapter, scope, company));
    if (config.sections.monthly && scope.monthly.length > 1) {
      list.push({
        chapter,
        body: (
          <>
            <SectionTitle title="Monthly Comparison" subtitle={company} />
            <MonthlyComparison months={scope.monthly} selected={scope.focusMonth} scopeLabel={company} layout="report" />
          </>
        ),
      });
    }
    if (config.sections.insights) {
      const cRec = analyzeRecurrence(rows.filter((r) => companyOf(r) === company));
      list.push({
        chapter,
        body: (
          <>
            <SectionTitle title="Recurring Patterns & Root Causes" subtitle="Statistics only; AI commentary covers all companies together" />
            <RecurrenceCards groups={cRec.groups.slice(0, 6)} insights={null} />
            <Block title="Defects by Root-Cause Group" note={company}>
              <RootCauseTable summary={summarizeRootCauses(rows, rowItems, checkResults, (i) => inPeriod.has(rows[i]) && companyOf(rows[i]) === company)} />
            </Block>
          </>
        ),
      });
    }
    startChapter(list, company, `${periodLabel} · benchmarked against all companies`);
  });

  /* Appendix */
  if (config.sections.dataQuality) {
    const counts = new Map<WarningType, number>();
    data.issues.forEach((r) => new Set(r.warnings.map((w) => w.type)).forEach((t) => counts.set(t, (counts.get(t) ?? 0) + 1)));
    const list: PageSpec[] = [
      {
        chapter: "Appendix",
        body: (
          <>
            <SectionTitle title="Data Quality" subtitle="Checks on every uploaded row" />
            <Block title="Rows Flagged by Check" note={`${data.issues.size} of ${data.qualityRowCount} rows have at least one finding · AI review: ${data.reviewed.checked}/${data.reviewed.total} unique rows reviewed`}>
              <table className="w-full text-[11px]">
                <thead className="text-left text-zinc-500">
                  <tr className="border-b border-zinc-200">
                    <th className="py-1 font-semibold">Check</th>
                    <th className="py-1 font-semibold">What It Means</th>
                    <th className="py-1 font-semibold">Level</th>
                    <th className="py-1 text-right font-semibold">Rows</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 align-top">
                  {[...counts].sort((x, y) => y[1] - x[1]).map(([type, count]) => (
                    <tr key={type}>
                      <td className="py-1 pr-2 font-medium">{WARNING_CATALOG[type].label}</td>
                      <td className="py-1 pr-2 text-zinc-600">{WARNING_CATALOG[type].description}</td>
                      <td className="py-1 pr-2 capitalize text-zinc-600">{WARNING_CATALOG[type].level}</td>
                      <td className="py-1 text-right tabular-nums">{count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Block>
            <p className="text-[10.5px] leading-relaxed text-zinc-500">
              Change Requests are identified by Status (CR statuses) and excluded from SLA and issue counts. SLA business time is 09:00–18:00
              Monday–Friday excluding Thai public holidays. AI content is produced by a language model and should be reviewed before distribution.
            </p>
          </>
        ),
      },
    ];
    startChapter(list, "Appendix", "Data quality and method notes");
  }

  return pages;
}

function Sheet({ index, total, chapter, title, footer, children }: { index: number; total: number; chapter: string; title: string; footer: string; children: ReactNode }) {
  return (
    <section className="report-page" data-page={index}>
      <div className="flex items-center justify-between border-b border-zinc-200 pb-1.5 text-[9.5px] text-zinc-500">
        <span className="font-semibold text-brand-700">{title}</span>
        <span>{chapter}</span>
      </div>
      <div className="report-page-body min-h-0 flex-1 space-y-3 overflow-hidden pt-3">{children}</div>
      <div className="flex items-center justify-between border-t border-zinc-200 pt-1.5 text-[9.5px] text-zinc-500">
        <span>{footer}</span>
        <span>Page {index} of {total}</span>
      </div>
    </section>
  );
}

/** Cover page with contents, then every page as a fixed A4 sheet. */
export default function ReportDocument({ data, generated }: { data: ReportData; generated: string }) {
  const { config, meta, insights: ai } = data;
  const periodLabel = describePeriod(config.period);
  const scopeLabel = config.scope === "overall" ? "All companies" : config.scope === "company" ? config.company ?? "" : "All companies + each company";
  const title = meta.title || "AMS Monthly Defect Report";
  const pages = buildPages(data);
  const total = pages.length + 1;
  const periodRows = buildScope(data.rows, config.period, null).periodRows.length;

  const contents = pages
    .map((p, i) => (p.chapterStart ? { ...p.chapterStart, page: i + 2 } : null))
    .filter((c): c is NonNullable<typeof c> => c !== null);

  const footer = `${periodLabel} · ${scopeLabel}`;

  return (
    <>
      {/* Cover */}
      <Sheet index={1} total={total} chapter="Cover" title={title} footer={footer}>
        <div className="rounded-xl bg-brand-700 px-6 py-7 text-white">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-100">AMS Defect Report</p>
          <h1 className="mt-2 text-[26px] font-bold leading-tight">{title}</h1>
          <p className="mt-1 text-sm text-brand-100">{periodLabel} · {scopeLabel}</p>
        </div>
        <dl className="grid grid-cols-[7rem_1fr] gap-y-1 text-[12px]">
          {meta.preparedBy && (<><dt className="text-zinc-500">Prepared by</dt><dd className="font-medium">{meta.preparedBy}</dd></>)}
          <dt className="text-zinc-500">Generated</dt><dd>{generated}</dd>
          <dt className="text-zinc-500">Source</dt><dd className="text-zinc-600">
            {data.fileName} · {periodRows.toLocaleString()} rows in period
            {config.statusView === "reported" && " · carried-over defects as each month's report recorded them"}
            {config.statusView === "latest" && " · carried-over defects with their latest status"}
          </dd>
        </dl>

        {meta.notes.trim() && (
          <Block title="Commentary">
            <p className="whitespace-pre-wrap text-[12px] leading-relaxed">{meta.notes.trim()}</p>
          </Block>
        )}
        {config.sections.insights && ai?.summary && (
          <Block title="AI Summary" note={`${ai.model} · AI output, reviewed by the author`}>
            <p className="text-[12px] leading-relaxed">{ai.summary}</p>
            <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[11.5px] leading-snug">
              {ai.keyFindings.map((f, i) => <li key={i}>{f}</li>)}
            </ul>
          </Block>
        )}

        <Block title="Contents">
          <ol className="space-y-1 text-[12px]">
            {contents.map((c) => (
              <li key={c.number} className="flex items-baseline gap-2">
                <span className="w-5 font-semibold text-brand-700">{c.number}</span>
                <span className="font-medium">{c.title}</span>
                <span className="flex-1 border-b border-dotted border-zinc-300" />
                <span className="tabular-nums text-zinc-600">{c.page}</span>
              </li>
            ))}
          </ol>
        </Block>
      </Sheet>

      {pages.map((p, i) => (
        <Fragment key={i}>
          <Sheet index={i + 2} total={total} chapter={p.chapter} title={title} footer={footer}>
            {p.chapterStart && (
              <div className="flex items-center gap-4 rounded-lg bg-brand-700 px-5 py-3.5 text-white">
                <span className="text-3xl font-bold tabular-nums text-brand-200">{String(p.chapterStart.number).padStart(2, "0")}</span>
                <div>
                  <p className="text-lg font-bold leading-tight">{p.chapterStart.title}</p>
                  <p className="text-[11px] text-brand-100">{p.chapterStart.subtitle}</p>
                </div>
              </div>
            )}
            {p.body}
          </Sheet>
        </Fragment>
      ))}
    </>
  );
}
