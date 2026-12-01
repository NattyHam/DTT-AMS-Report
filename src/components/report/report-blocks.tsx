"use client";

import type { ReactNode } from "react";

import { RankedBars, SplitBar, StackedBars } from "@/components/charts/bars";
import { Heatmap } from "@/components/charts/Heatmap";
import CompanySeverityTable from "@/components/dashboard/company-severity/CompanySeverityTable";
import CompanyStatusTable from "@/components/dashboard/company-status/CompanyStatusTable";
import DefectTypeTable from "@/components/dashboard/defect-type/DefectTypeTable";
import { deltaOf } from "@/components/dashboard/MonthlyComparison";
import SeverityStatusTable from "@/components/dashboard/severity-status/SeverityStatusTable";
import SLATable from "@/components/dashboard/sla-analysis/SLATable";
import { StatTile } from "@/components/ui/stat-tile";
import { CHART_COLORS, SEVERITY_COLORS, STATUS_COLORS } from "@/config/chart-theme";
import { cn } from "@/lib/utils";
import type { LessonLearned, RecurrenceInsight } from "@/modules/ai/insights";
import type { MonthSummary } from "@/modules/dashboard/period/period-analysis";
import { SEVERITY_ORDER } from "@/modules/dashboard/sla/sla-analysis";
import type { Analysis, Scope } from "@/modules/dashboard/stats-scope";
import type { RecurrenceGroup } from "@/modules/insights/recurrence";
import type { RootCauseSummary } from "@/modules/insights/root-causes";

/* ---------------- layout primitives ---------------- */

export function Block({ title, note, children, className }: { title: string; note?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0 rounded-lg border border-zinc-300 p-3", className)}>
      <p className="text-[13px] font-semibold text-ink">{title}</p>
      {note && <p className="text-[11px] text-zinc-500">{note}</p>}
      <div className="mt-2">{children}</div>
    </div>
  );
}

export function SectionTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="flex items-baseline gap-3 border-b-2 border-brand-600 pb-1.5">
      <h2 className="text-[15px] font-bold text-ink">{title}</h2>
      {subtitle && <span className="text-[11px] text-zinc-500">{subtitle}</span>}
    </div>
  );
}

/** Compacts the dashboard's wide tables so they fit A4 width. */
export function CompactTable({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <Block title={title} note={note}>
      <div className="[&_table]:min-w-0 [&_table]:text-[10.5px] [&_td]:px-2 [&_td]:py-1 [&_th]:px-2 [&_th]:py-1 [&>div>div]:rounded-md [&>div>div]:border-zinc-200">
        {children}
      </div>
    </Block>
  );
}

/* ---------------- KPI tiles ---------------- */

export function KpiGrid({ scope, benchmark }: { scope: Scope; benchmark: boolean }) {
  const { scoped, all, h, hAll, current, previous } = scope;
  const d = (pick: (m: MonthSummary) => number | null, better: boolean | null, unit?: "pts") => {
    if (!current || !previous) return undefined;
    const r = deltaOf(pick(current), pick(previous), better, unit);
    return r ? { ...r, label: `vs ${previous.label}` } : undefined;
  };
  const vs = (v: string) => (benchmark ? ` · all: ${v}` : "");
  const m = scoped.sla.filteredMetrics;

  return (
    <div className="grid grid-cols-3 gap-2">
      <StatTile label="Issues (excl. CR)" value={scoped.dist.totalIssues} delta={d((x) => x.total, false)} hint={`${scoped.dist.excludedCRs} CRs excluded${vs(String(all.dist.totalIssues))}`} />
      <StatTile label="SLA Compliance" value={`${h.compliance.toFixed(1)}%`} meter={h.compliance} delta={d((x) => x.compliance, true, "pts")} tone={h.compliance >= 90 ? "good" : h.compliance >= 75 ? "warning" : "bad"} hint={`${m.beyondSLA} beyond SLA${vs(`${hAll.compliance.toFixed(1)}%`)}`} />
      <StatTile label="Closed" value={`${h.closedPct.toFixed(1)}%`} meter={h.closedPct} delta={d((x) => x.closedPct, true, "pts")} tone="good" hint={`${h.carry} carry forward${vs(`${hAll.closedPct.toFixed(1)}%`)}`} />
      <StatTile label="Sev 1 + Sev 2" value={h.highSev} delta={d((x) => x.highSev, false)} tone={h.highSev ? "bad" : "good"} hint={`${h.highSevPct.toFixed(0)}% of issues${vs(`${hAll.highSevPct.toFixed(0)}%`)}`} />
      <StatTile label="Still Open" value={scoped.backlog.openCount} delta={d((x) => x.open, false)} tone={scoped.backlog.openCount ? "warning" : "good"} hint={scoped.backlog.medianAgeDays !== null ? `median age ${scoped.backlog.medianAgeDays} days` : "nothing open"} />
      <StatTile label="Change Requests" value={scoped.dist.excludedCRs} delta={d((x) => x.crs, null)} hint="CR status, excluded from SLA" />
    </div>
  );
}

/* ---------------- trend (SVG scales to its box, prints crisply) ---------------- */

export function TrendSvg({ data }: { data: { date: string; total: number }[] }) {
  if (data.length === 0) return <p className="text-xs text-zinc-400">No dated issues.</p>;
  const width = 660;
  const height = 150;
  const pad = { l: 26, r: 10, t: 22, b: 18 };
  const max = Math.max(...data.map((d) => d.total), 1);
  const x = (i: number) => pad.l + (data.length === 1 ? 0 : (i / (data.length - 1)) * (width - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / max) * (height - pad.t - pad.b);
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.total).toFixed(1)}`).join(" ");
  const area = `${line} L${x(data.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
  const peak = data.reduce((p, d, i) => (d.total > data[p].total ? i : p), 0);
  const fmt = (k: string) => k.split("-").reverse().slice(0, 2).join("/");
  const ticks = [0, Math.floor((data.length - 1) / 2), data.length - 1].filter((v, i, a) => a.indexOf(v) === i);
  const peakAnchor = peak < data.length * 0.15 ? "start" : peak > data.length * 0.85 ? "end" : "middle";

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full" role="img" aria-label="Issues created per day">
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1={pad.l} x2={width - pad.r} y1={y(max * f)} y2={y(max * f)} stroke={CHART_COLORS.grid} />
          <text x={pad.l - 5} y={y(max * f) + 3} fontSize={9} textAnchor="end" fill={CHART_COLORS.muted}>{Math.round(max * f)}</text>
        </g>
      ))}
      <path d={area} fill={CHART_COLORS.primary} fillOpacity={0.12} />
      <path d={line} fill="none" stroke={CHART_COLORS.primary} strokeWidth={1.75} strokeLinejoin="round" />
      <circle cx={x(peak)} cy={y(data[peak].total)} r={3.5} fill={CHART_COLORS.highlight} />
      <text x={x(peak)} y={y(data[peak].total) - 7} fontSize={9} textAnchor={peakAnchor} fill={CHART_COLORS.text} fontWeight={600}>
        Peak {data[peak].total} · {fmt(data[peak].date)}
      </text>
      {ticks.map((i) => (
        <text key={i} x={x(i)} y={height - 4} fontSize={9} textAnchor={i === 0 ? "start" : i === data.length - 1 ? "end" : "middle"} fill={CHART_COLORS.muted}>
          {fmt(data[i].date)}
        </text>
      ))}
    </svg>
  );
}

/* ---------------- chart blocks ---------------- */

const SLA_SEGMENTS = [
  { key: "within", label: "Within SLA", color: CHART_COLORS.within },
  { key: "beyond", label: "Beyond SLA", color: CHART_COLORS.beyond },
];
const STATUS_SEGMENTS = [
  { key: "closed", label: "Closed", color: CHART_COLORS.closed },
  { key: "carryForward", label: "Carry Forward", color: CHART_COLORS.carryForward },
];
const SEVERITY_SEGMENTS = SEVERITY_ORDER.map((s) => ({ key: s, label: s, color: SEVERITY_COLORS[s] }));

const pctTone = (v: number | null) => (v === null ? "text-zinc-400" : v >= 90 ? "text-[#11855e]" : v >= 75 ? "text-[#b87503]" : "text-[#c22f25]");

export function TrendBlock({ a }: { a: Analysis }) {
  return (
    <Block title="Issues Created per Day" note={`${a.trend.totalIssues} rows logged (incl. CRs) · avg ${a.trend.dailyAverage.toFixed(1)} per day`}>
      <TrendSvg data={a.trend.dailyIssues} />
    </Block>
  );
}

export function SeverityMixBlock({ a }: { a: Analysis }) {
  const m = a.sla.filteredMetrics;
  return (
    <Block title="Severity Mix" note="Excluding CRs">
      <RankedBars
        sort={false}
        labelWidth="w-24"
        total={a.dist.totalIssues}
        items={SEVERITY_ORDER.map((s) => ({ name: s, count: a.dist.severityDistribution.find((d) => d.name === s)?.count ?? 0, color: SEVERITY_COLORS[s] }))}
      />
      <div className="mt-3 border-t border-zinc-100 pt-2">
        <SplitBar segments={[{ label: "Within", value: m.withinSLA, color: CHART_COLORS.within }, { label: "Beyond", value: m.beyondSLA, color: CHART_COLORS.beyond }]} />
      </div>
    </Block>
  );
}

export function SlaBySeverityBlock({ a }: { a: Analysis }) {
  return (
    <Block title="SLA by Severity" note="Within vs beyond target">
      <StackedBars labelWidth="w-24" segments={SLA_SEGMENTS} rows={a.sla.severityBreakdown.map((s) => ({ name: s.severity, values: { within: s.withinSLA, beyond: s.beyondSLA } }))} />
    </Block>
  );
}

export function ClosedVsCarryBlock({ a, all, by, highlight }: { a: Analysis; all: Analysis; by: "company" | "severity" | "defectType"; highlight?: string }) {
  const rows =
    by === "company"
      ? all.company.companies.map((c) => ({ name: c.company, values: { closed: c.closed, carryForward: c.carryForward } }))
      : by === "severity"
        ? a.severity.breakdown.map((b) => ({ name: b.severity, values: { closed: b.closed, carryForward: b.carryForward } }))
        : [...a.defect.defectTypes].sort((x, y) => y.total - x.total).map((d) => ({ name: d.defectType, values: { closed: d.closed, carryForward: d.carryForward } }));
  const label = by === "company" ? "Company" : by === "severity" ? "Severity" : "Defect Type";
  return (
    <Block title={`Closed vs Carry Forward by ${label}`} note={by === "company" && highlight ? `All companies · ${highlight} highlighted` : "Excluding CRs"}>
      <StackedBars labelWidth={by === "defectType" ? "w-40" : "w-24"} segments={STATUS_SEGMENTS} rows={rows} highlight={by === "company" ? highlight : undefined} />
    </Block>
  );
}

export function BacklogBlock({ a }: { a: Analysis }) {
  return (
    <Block title="Open Backlog by Age" note={`${a.backlog.openCount} open issues by Defect Ageing`}>
      <StackedBars labelWidth="w-20" segments={SEVERITY_SEGMENTS} rows={a.backlog.buckets.map((b) => ({ name: b.label, values: b.bySeverity }))} />
      {a.backlog.oldest.length > 0 && (
        <ul className="mt-2 space-y-0.5 border-t border-zinc-100 pt-2 text-[11px]">
          {a.backlog.oldest.slice(0, 5).map((o) => (
            <li key={o.rowIndex} className="flex gap-2">
              <span className="w-9 shrink-0 font-semibold tabular-nums text-[#c22f25]">{o.ageDays} d</span>
              <span className="truncate text-zinc-600">{o.trackingId} · {o.company} · {o.severity} · {o.status.replace(/^\d+_/, "")}</span>
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}

export function TimelinessBlock({ a }: { a: Analysis }) {
  return (
    <Block title="Response & Resolution Time vs Target" note="Median per severity and share within target · business hours excl. weekends and Thai holidays">
      <table className="w-full text-[11px]">
        <thead className="text-left text-zinc-500">
          <tr className="border-b border-zinc-200">
            <th className="py-1 font-semibold">Severity</th>
            <th className="py-1 text-right font-semibold">Median Response</th>
            <th className="py-1 text-right font-semibold">On Time</th>
            <th className="py-1 text-right font-semibold">Median Resolution</th>
            <th className="py-1 text-right font-semibold">On Time</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {a.timeliness.map((t) => (
            <tr key={t.severity}>
              <td className="py-1 font-medium">{t.severity}</td>
              <td className="py-1 text-right tabular-nums">{t.medianResponseHours !== null ? `${t.medianResponseHours.toFixed(1)} h` : "-"} <span className="text-zinc-400">/ {t.responseTarget}</span></td>
              <td className={cn("py-1 text-right font-semibold tabular-nums", pctTone(t.responseWithinPct))}>{t.responseWithinPct !== null ? `${t.responseWithinPct.toFixed(0)}%` : "-"}</td>
              <td className="py-1 text-right tabular-nums">{t.medianResolutionDays !== null ? `${t.medianResolutionDays} bd` : "-"}</td>
              <td className={cn("py-1 text-right font-semibold tabular-nums", pctTone(t.resolutionWithinPct))}>{t.resolutionWithinPct !== null ? `${t.resolutionWithinPct.toFixed(0)}%` : "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Block>
  );
}

export function DefectTypesBlock({ a }: { a: Analysis }) {
  return (
    <Block title="Defect Types" note="Ranked by number of issues">
      <RankedBars labelWidth="w-40" total={a.defect.totalIssues} items={a.defect.defectTypes.map((d) => ({ name: d.defectType, count: d.total }))} />
    </Block>
  );
}

export function IssueStatusBlock({ a }: { a: Analysis }) {
  return (
    <Block title="Issue Status" note="Current workflow status, excluding CRs">
      <RankedBars labelWidth="w-36" total={a.dist.totalIssues} items={a.dist.statusDistribution.map((s) => ({ name: s.name.replace(/^Issue /, ""), count: s.count }))} />
    </Block>
  );
}

export function IssuesByCompanyBlock({ all, highlight }: { all: Analysis; highlight?: string }) {
  return (
    <Block title="Issues by Company" note={highlight ? `All companies · ${highlight} highlighted` : "Excluding CRs"}>
      <RankedBars
        labelWidth="w-28"
        total={all.dist.totalIssues}
        items={all.dist.companyDistribution.map((c) => ({ name: c.name, count: c.count, color: !highlight || c.name === highlight ? CHART_COLORS.primary : "#c9d9ef" }))}
      />
    </Block>
  );
}

export function CompanySeverityBlock({ all, highlight }: { all: Analysis; highlight?: string }) {
  return (
    <Block title="Company × Severity" note={highlight ? `All companies · ${highlight} highlighted` : "Issues per company and severity, excluding CRs"}>
      <Heatmap
        rows={all.companySeverity.companies.map((c) => c.company)}
        columns={SEVERITY_ORDER}
        highlight={highlight}
        value={(r, c) => all.companySeverity.companies.find((x) => x.company === r)?.severityCounts[c as (typeof SEVERITY_ORDER)[number]] ?? 0}
        rowTotal={(r) => all.companySeverity.companies.find((x) => x.company === r)?.total ?? 0}
      />
    </Block>
  );
}

/* ---------------- statistic tables (same tables as the dashboard) ---------------- */

export function StatTables({ a, which }: { a: Analysis; which: ("sla" | "severity" | "company" | "companySeverity" | "defectType")[] }) {
  return (
    <div className="space-y-3">
      {which.includes("sla") && (
        <CompactTable title="SLA Statistics by Severity" note="Excluding CRs">
          <SLATable data={a.sla.severityBreakdown} />
        </CompactTable>
      )}
      {which.includes("severity") && (
        <CompactTable title="Issues by Severity and Status">
          <SeverityStatusTable data={a.severity.breakdown} grandTotal={a.severity.grandTotal} grandTotalClosed={a.severity.grandTotalClosed} grandTotalCarryForward={a.severity.grandTotalCarryForward} />
        </CompactTable>
      )}
      {which.includes("company") && (
        <CompactTable title="Issues by Company and Status">
          <CompanyStatusTable data={a.company.companies} />
        </CompactTable>
      )}
      {which.includes("companySeverity") && (
        <CompactTable title="Issues by Company and Severity">
          <CompanySeverityTable data={a.companySeverity.companies} grandTotalBySeverity={a.companySeverity.grandTotalBySeverity} grandTotal={a.companySeverity.grandTotal} />
        </CompactTable>
      )}
      {which.includes("defectType") && (
        <CompactTable title="Issues by Defect Type and Status">
          <DefectTypeTable data={a.defect.defectTypes} />
        </CompactTable>
      )}
    </div>
  );
}

/* ---------------- recurring defects ---------------- */

const PRIORITY_STYLE: Record<RecurrenceInsight["priority"], string> = {
  high: "bg-[#fdeeec] text-[#a3261d]",
  medium: "bg-[#fff5df] text-[#8a5a00]",
  low: "bg-zinc-100 text-zinc-600",
};

export function RecurrenceCards({ groups, insights }: { groups: RecurrenceGroup[]; insights: RecurrenceInsight[] | null }) {
  const byId = new Map((insights ?? []).map((i) => [i.id, i]));
  const dm = (k: string | null) => (k ? k.split("-").reverse().slice(0, 2).join("/") : "-");
  if (groups.length === 0) return <p className="text-xs text-zinc-500">No recurring defects: every description is unique.</p>;

  return (
    <div className="space-y-2">
      {groups.map((g) => {
        const ai = byId.get(g.id);
        return (
          <div key={g.id} className="rounded-lg border border-zinc-300 p-2.5">
            <div className="flex items-start gap-2">
              <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600">{g.id}</span>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-semibold text-ink">{g.title}</p>
                <p className="text-[11px] text-zinc-500">
                  {g.defectTypes[0]?.name} · {g.count}× · {g.recurredAfterFix} after an earlier fix · {dm(g.firstDate)}–{dm(g.lastDate)} · {g.openCount} open · {g.beyondSlaCount} beyond SLA
                </p>
              </div>
              {ai && <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-semibold capitalize", PRIORITY_STYLE[ai.priority])}>{ai.priority}</span>}
            </div>
            {ai && (
              <dl className="mt-2 grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-1 text-[11px] leading-snug">
                <dt className="font-semibold text-zinc-500">Likely Cause</dt><dd className="text-zinc-800">{ai.likelyCause}</dd>
                <dt className="font-semibold text-zinc-500">How It Was Handled</dt><dd className="text-zinc-800">{ai.previousFix}</dd>
                <dt className="font-semibold text-zinc-500">Why It Came Back</dt><dd className="text-zinc-800">{ai.whyRecurred}</dd>
                <dt className="font-semibold text-brand-700">Recommended Action</dt><dd className="font-medium text-ink">{ai.recommendation}</dd>
              </dl>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- root causes & lessons ---------------- */

export function RootCauseTable({ summary }: { summary: RootCauseSummary }) {
  if (summary.reviewed === 0) {
    return <p className="text-xs text-zinc-500">Not available: run the AI content review to classify root causes.</p>;
  }
  const max = Math.max(1, ...summary.items.map((i) => i.count));
  return (
    <table className="w-full text-[11px]">
      <thead className="text-left text-zinc-500">
        <tr className="border-b border-zinc-200">
          <th className="py-1 font-semibold">Root-Cause Group</th>
          <th className="py-1 font-semibold">Defects</th>
          <th className="py-1 text-right font-semibold">Beyond SLA</th>
          <th className="py-1 text-right font-semibold">Open</th>
          <th className="py-1 pl-3 font-semibold">Main Defect Type</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-zinc-100">
        {summary.items.map((i) => (
          <tr key={i.id}>
            <td className="py-1 pr-2 font-medium text-ink">{i.name}</td>
            <td className="py-1">
              <div className="flex items-center gap-2">
                <div className="h-1.5 w-20 rounded-full bg-zinc-100">
                  <div className="h-full rounded-full" style={{ width: `${(i.count / max) * 100}%`, backgroundColor: CHART_COLORS.primary }} />
                </div>
                <span className="tabular-nums">{i.count} · {i.share.toFixed(0)}%</span>
              </div>
            </td>
            <td className="py-1 text-right tabular-nums" style={{ color: i.beyondShare >= 25 ? STATUS_COLORS.critical : undefined }}>{i.beyond} ({i.beyondShare.toFixed(0)}%)</td>
            <td className="py-1 text-right tabular-nums">{i.open}</td>
            <td className="py-1 pl-3 text-zinc-600">{i.types[0]?.[0]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const LESSON_STATUS = { missing: "Not in Place", partial: "Partly in Place", in_place: "In Place" } as const;

export function LessonsBlock({ lessons }: { lessons: LessonLearned[] }) {
  return (
    <Block title="Lessons Learned & Next Actions">
      <table className="w-full text-[11px]">
        <thead className="text-left text-zinc-500">
          <tr className="border-b border-zinc-200">
            <th className="py-1 font-semibold">Lesson</th>
            <th className="py-1 font-semibold">Action</th>
            <th className="py-1 font-semibold">Owner</th>
            <th className="py-1 font-semibold">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 align-top">
          {lessons.map((l, i) => (
            <tr key={i}>
              <td className="py-1 pr-2 font-medium">{l.lesson}</td>
              <td className="py-1 pr-2">{l.action}</td>
              <td className="py-1 pr-2 text-zinc-600">{l.owner}</td>
              <td className="whitespace-nowrap py-1 font-semibold" style={{ color: l.status === "missing" ? "#c22f25" : l.status === "partial" ? "#b87503" : "#11855e" }}>
                {LESSON_STATUS[l.status]}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Block>
  );
}
