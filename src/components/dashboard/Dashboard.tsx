"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Hourglass,
  Layers,
  ShieldAlert,
  Timer,
  TriangleAlert,
} from "lucide-react";

import { RankedBars, SplitBar, StackedBars } from "@/components/charts/bars";
import { Heatmap } from "@/components/charts/Heatmap";
import { ChartCard, PageGroup, Section } from "@/components/ui/section";
import { StatTile } from "@/components/ui/stat-tile";
import { Tabs } from "@/components/ui/tabs";
import { CHART_COLORS, SEVERITY_COLORS, STATUS_COLORS } from "@/config/chart-theme";
import { cn } from "@/lib/utils";
import { SEVERITY_ORDER } from "@/modules/dashboard/sla/sla-analysis";
import { analyze, companiesIn, companyOf, defaultPeriod, headline } from "@/modules/dashboard/stats-scope";
import {
  dateBounds,
  describePeriod,
  filterByPeriod,
  listMonths,
  monthLabel,
  summarizeMonths,
  type MonthSummary,
  type Period,
} from "@/modules/dashboard/period/period-analysis";
import type { StatusView } from "@/modules/data-quality/carry-over";
import type { CSVRow } from "@/types/dataset";

import CompanySeverityTable from "./company-severity/CompanySeverityTable";
import CompanyStatusTable from "./company-status/CompanyStatusTable";
import DefectTypeTable from "./defect-type/DefectTypeTable";
import SeverityStatusTable from "./severity-status/SeverityStatusTable";
import SLATable from "./sla-analysis/SLATable";
import FilterBar, { ALL_COMPANIES } from "./FilterBar";
import MonthlyComparison, { deltaOf } from "./MonthlyComparison";
import TrendCard from "./TrendCard";

const STATUS_SEGMENTS = [
  { key: "closed", label: "Closed", color: CHART_COLORS.closed },
  { key: "carryForward", label: "Carry Forward", color: CHART_COLORS.carryForward },
];

const SLA_SEGMENTS = [
  { key: "within", label: "Within SLA", color: CHART_COLORS.within },
  { key: "beyond", label: "Beyond SLA", color: CHART_COLORS.beyond },
];

const SEVERITY_SEGMENTS = SEVERITY_ORDER.map((s) => ({ key: s, label: s, color: SEVERITY_COLORS[s] }));

type StatusDimension = "company" | "severity" | "defectType";
type TableTab = "sla" | "company" | "defectType" | "severity" | "companySeverity";


const pctTone = (v: number | null) => (v === null ? "text-zinc-400" : v >= 90 ? "text-[#11855e]" : v >= 75 ? "text-[#b87503]" : "text-[#c22f25]");

/** Statistics page: rule-based numbers only (AI lives on the Insights page). */
/**
 * `latestRows`: each defect once, with its newest status. `reportedRows`: each defect as the report of
 * its creation month recorded it. They differ only when a defect appears in several monthly files.
 */
export default function Dashboard({ latestRows, reportedRows }: { latestRows: CSVRow[]; reportedRows: CSVRow[] }) {
  const [statusBy, setStatusBy] = useState<StatusDimension>("company");
  const [table, setTable] = useState<TableTab>("sla");
  const [company, setCompany] = useState<string>(ALL_COMPANIES);
  const [periodChoice, setPeriod] = useState<Period | null>(null);
  const [viewChoice, setView] = useState<StatusView | null>(null);

  // Both views hold the same defects (same creation dates), so months and bounds do not depend on the view.
  const months = useMemo(() => listMonths(latestRows), [latestRows]);
  const bounds = useMemo(() => dateBounds(latestRows), [latestRows]);
  // Default: the latest month when the data covers several months (a monthly report), otherwise everything.
  const period: Period = useMemo(
    () => {
      // A month picked before a new file was loaded may not exist any more.
      const stale = periodChoice?.kind === "month" && !months.some((x) => x.key === periodChoice.month);
      if (periodChoice && !stale) return periodChoice;
      return defaultPeriod(months);
    },
    [periodChoice, months]
  );

  // One month: what that month's report said. All months / a range: how every defect ended up.
  const hasCarryOver = latestRows !== reportedRows;
  const view: StatusView = viewChoice ?? (period.kind === "month" ? "reported" : "latest");
  const rows = hasCarryOver && view === "reported" ? reportedRows : latestRows;

  const filtered = company !== ALL_COMPANIES;

  const periodRows = useMemo(() => filterByPeriod(rows, period), [rows, period]);
  const companies = useMemo(() => companiesIn(periodRows), [periodRows]);

  const scopedRows = useMemo(
    () => (filtered ? periodRows.filter((r) => companyOf(r) === company) : periodRows),
    [periodRows, company, filtered]
  );

  // "all" = every company in the period (comparison charts, benchmarks); "scoped" = the current selection.
  const all = useMemo(() => analyze(periodRows), [periodRows]);
  const scoped = useMemo(() => (filtered ? analyze(scopedRows) : all), [filtered, scopedRows, all]);

  // Month-over-month spans every month, for the selected company.
  const monthly = useMemo(
    () => summarizeMonths(filtered ? rows.filter((r) => companyOf(r) === company) : rows),
    [rows, company, filtered]
  );
  const focusMonth = period.kind === "month" ? period.month : null;
  const focusIndex = focusMonth ? monthly.findIndex((x) => x.key === focusMonth) : -1;
  const current = focusIndex >= 0 ? monthly[focusIndex] : null;
  const previous = focusIndex > 0 ? monthly[focusIndex - 1] : null;
  const delta = (pick: (x: MonthSummary) => number | null, higherIsBetter: boolean | null, unit?: "pts") => {
    if (!current || !previous) return undefined;
    const d = deltaOf(pick(current), pick(previous), higherIsBetter, unit);
    return d ? { ...d, label: `vs ${previous.label}` } : undefined;
  };

  const { dist, trend, sla, defect, severity, backlog, timeliness } = scoped;
  const h = headline(scoped);
  const hAll = headline(all);
  const m = sla.filteredMetrics;
  const topType = [...defect.defectTypes].sort((x, y) => y.total - x.total)[0];
  const highlight = filtered ? company : undefined;
  const vs = (value: string) => (filtered ? ` · all: ${value}` : "");

  const statusRows =
    statusBy === "company"
      ? all.company.companies.map((c) => ({ name: c.company, values: { closed: c.closed, carryForward: c.carryForward } }))
      : statusBy === "severity"
        ? severity.breakdown.map((b) => ({ name: b.severity, values: { closed: b.closed, carryForward: b.carryForward } }))
        : [...defect.defectTypes]
            .sort((x, y) => y.total - x.total)
            .map((d) => ({ name: d.defectType, values: { closed: d.closed, carryForward: d.carryForward } }));

  const compareNote = filtered ? `All companies · ${company} highlighted` : "Excluding CRs";
  const scopeLabel = `${filtered ? company : "All companies"} · ${describePeriod(period)}`;

  return (
    <div className="space-y-6">
      <FilterBar
        companies={companies}
        company={company}
        onCompany={setCompany}
        months={months}
        bounds={bounds}
        period={period}
        onPeriod={setPeriod}
        scopedCount={scopedRows.length}
        totalCount={rows.length}
      />

      {hasCarryOver && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-2.5">
          <span className="text-sm font-medium text-ink">Defects carried over between monthly files</span>
          <Tabs
            variant="pill"
            size="sm"
            value={view}
            onChange={setView}
            items={[
              { value: "reported", label: period.kind === "month" ? `As in the ${monthLabel(period.month)} report` : "As each month's report recorded" },
              { value: "latest", label: "Latest status" },
            ]}
          />
          <span className="text-xs text-zinc-500">
            {view === "reported"
              ? "Each defect counted once, with the status its creation month's report had. Matches the reports already sent."
              : "Each defect counted once, with its status in the newest file. Shows how every defect ended up."}
          </span>
        </div>
      )}

      <PageGroup title="Overview" description={`${scopeLabel}${hasCarryOver ? ` · ${view === "reported" ? "as reported" : "latest status"}` : ""}`}>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <StatTile icon={<Layers />} label="Issues (excl. CR)" value={dist.totalIssues.toLocaleString()} delta={delta((x) => x.total, false)} hint={`${dist.excludedCRs} CRs excluded${vs(String(all.dist.totalIssues))}`} />
          <StatTile icon={<Timer />} label="SLA Compliance" value={`${h.compliance.toFixed(1)}%`} meter={h.compliance} delta={delta((x) => x.compliance, true, "pts")} tone={h.compliance >= 90 ? "good" : h.compliance >= 75 ? "warning" : "bad"} hint={`${m.beyondSLA} beyond SLA${vs(`${hAll.compliance.toFixed(1)}%`)}`} />
          <StatTile icon={<CheckCircle2 />} label="Closed" value={`${h.closedPct.toFixed(1)}%`} meter={h.closedPct} delta={delta((x) => x.closedPct, true, "pts")} tone="good" hint={`${h.carry} carry forward${vs(`${hAll.closedPct.toFixed(1)}%`)}`} />
          <StatTile icon={<ShieldAlert />} label="Sev 1 + Sev 2" value={h.highSev} delta={delta((x) => x.highSev, false)} tone={h.highSev ? "bad" : "good"} hint={`${h.highSevPct.toFixed(0)}% of issues${vs(`${hAll.highSevPct.toFixed(0)}%`)}`} />
          <StatTile icon={<Hourglass />} label="Still Open" value={backlog.openCount} delta={delta((x) => x.open, false)} tone={backlog.openCount ? "warning" : "good"} hint={backlog.medianAgeDays !== null ? `median age ${backlog.medianAgeDays} days` : "nothing open"} />
          <StatTile icon={<TriangleAlert />} label="Top Defect Type" value={topType ? topType.total : "-"} hint={topType?.defectType} />
        </div>

        <div className="grid gap-4 lg:grid-cols-12">
          <TrendCard rows={scopedRows} trend={trend} />
          <ChartCard title="Severity Mix" subtitle="Excluding CRs" className="lg:col-span-4">
            <RankedBars
              sort={false}
              labelWidth="w-24"
              total={dist.totalIssues}
              items={SEVERITY_ORDER.map((s) => ({
                name: s,
                count: dist.severityDistribution.find((d) => d.name === s)?.count ?? 0,
                color: SEVERITY_COLORS[s],
              }))}
            />
            <div className="mt-5 border-t border-zinc-100 pt-4">
              <p className="mb-2 text-xs font-medium text-zinc-500">SLA Overall</p>
              <SplitBar
                segments={[
                  { label: "Within", value: m.withinSLA, color: CHART_COLORS.within },
                  { label: "Beyond", value: m.beyondSLA, color: CHART_COLORS.beyond },
                ]}
              />
            </div>
          </ChartCard>
        </div>
      </PageGroup>

      {monthly.length > 1 && (
        <PageGroup
          title="Monthly Comparison"
          description={`${monthly.length} months · ${filtered ? company : "all companies"} · CRs excluded`}
        >
          <MonthlyComparison months={monthly} selected={focusMonth} scopeLabel={filtered ? company : "All companies"} />
        </PageGroup>
      )}

      <PageGroup title="SLA & Closure" description="How fast issues were handled and how many are still open">
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard title="SLA by Severity" subtitle="Within vs beyond target, excluding CRs">
            <StackedBars
              labelWidth="w-24"
              segments={SLA_SEGMENTS}
              rows={sla.severityBreakdown.map((s) => ({ name: s.severity, values: { within: s.withinSLA, beyond: s.beyondSLA } }))}
            />
          </ChartCard>

          <ChartCard
            title="Closed vs Carry Forward"
            subtitle={statusBy === "company" ? compareNote : "Excluding CRs"}
            actions={
              <Tabs
                variant="pill"
                size="sm"
                value={statusBy}
                onChange={setStatusBy}
                items={[
                  { value: "company", label: "Company" },
                  { value: "severity", label: "Severity" },
                  { value: "defectType", label: "Type" },
                ]}
              />
            }
          >
            <div className="max-h-64 overflow-y-auto pr-1">
              <StackedBars
                labelWidth={statusBy === "defectType" ? "w-40" : "w-24"}
                segments={STATUS_SEGMENTS}
                rows={statusRows}
                highlight={statusBy === "company" ? highlight : undefined}
              />
            </div>
          </ChartCard>
        </div>
      </PageGroup>

      <PageGroup title="Backlog & Timeliness" description="What is still open, and how fast issues are answered and resolved">
        <div className="grid gap-4 lg:grid-cols-12">
          <ChartCard
            title="Open Backlog by Age"
            subtitle={`${backlog.openCount} open issues (not closed, rejected or CR), by Defect Ageing`}
            className="lg:col-span-5"
          >
            <StackedBars
              labelWidth="w-24"
              segments={SEVERITY_SEGMENTS}
              rows={backlog.buckets.map((b) => ({ name: b.label, values: b.bySeverity }))}
            />
            {backlog.oldest.length > 0 && (
              <div className="mt-4 border-t border-zinc-100 pt-3">
                <p className="mb-2 text-xs font-medium text-zinc-500">Oldest Open Issues</p>
                <ul className="space-y-1.5">
                  {backlog.oldest.map((item) => (
                    <li key={item.rowIndex} className="flex items-center gap-2 text-xs" title={item.description}>
                      <span className="w-14 shrink-0 font-semibold tabular-nums text-[#c22f25]">{item.ageDays} d</span>
                      <span className="shrink-0 font-medium text-ink">{item.trackingId}</span>
                      <span className="min-w-0 flex-1 truncate text-zinc-500">{item.company} · {item.severity} · {item.status.replace(/^\d+_/, "")}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </ChartCard>

          <ChartCard
            title="Response & Resolution Time vs Target"
            subtitle="Median time per severity and share within the SLA target · business hours 09–18 Mon–Fri excluding Thai holidays (Sev 1 in clock hours)"
            className="lg:col-span-7"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-left text-[11px] uppercase tracking-wide text-zinc-500">
                  <tr className="border-b border-zinc-200">
                    <th className="py-2 pr-2 font-semibold">Severity</th>
                    <th className="py-2 pr-2 text-right font-semibold">Median Response</th>
                    <th className="py-2 pr-2 text-right font-semibold">On Time</th>
                    <th className="py-2 pr-2 text-right font-semibold">Median Resolution</th>
                    <th className="py-2 text-right font-semibold">On Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {timeliness.map((t) => (
                    <tr key={t.severity}>
                      <td className="py-2 pr-2">
                        <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                          <span className="size-2 rounded-sm" style={{ backgroundColor: SEVERITY_COLORS[t.severity] }} />
                          {t.severity}
                        </span>
                      </td>
                      <td className="py-2 pr-2 text-right tabular-nums text-zinc-700">
                        {t.medianResponseHours !== null ? `${t.medianResponseHours.toFixed(1)} h` : "-"}
                        <span className="block text-[11px] text-zinc-400">target {t.responseTarget}</span>
                      </td>
                      <td className={cn("py-2 pr-2 text-right font-semibold tabular-nums", pctTone(t.responseWithinPct))}>
                        {t.responseWithinPct !== null ? `${t.responseWithinPct.toFixed(0)}%` : "-"}
                      </td>
                      <td className="py-2 pr-2 text-right tabular-nums text-zinc-700">
                        {t.medianResolutionDays !== null ? `${t.medianResolutionDays} bd` : "-"}
                        <span className="block text-[11px] text-zinc-400">target {t.resolutionTarget.replace(/ to restore.*$/, "").replace("Next planned batch maintenance ", "")}</span>
                      </td>
                      <td className={cn("py-2 text-right font-semibold tabular-nums", pctTone(t.resolutionWithinPct))}>
                        {t.resolutionWithinPct !== null ? `${t.resolutionWithinPct.toFixed(0)}%` : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 flex flex-wrap gap-x-4 text-[11px] text-zinc-500">
              <span><span className="font-semibold" style={{ color: STATUS_COLORS.good }}>●</span> ≥ 90% on time</span>
              <span><span className="font-semibold" style={{ color: STATUS_COLORS.warning }}>●</span> 75–90%</span>
              <span><span className="font-semibold" style={{ color: STATUS_COLORS.critical }}>●</span> below 75%</span>
              <span>bd = business days, excluding weekends and Thai public holidays</span>
            </p>
          </ChartCard>
        </div>
      </PageGroup>

      <PageGroup title="Breakdown" description="Where the issues come from">
        <div className="grid gap-4 lg:grid-cols-12">
          <ChartCard title="Defect Types" subtitle="Ranked by number of issues" className="lg:col-span-5">
            <RankedBars
              limit={8}
              labelWidth="w-44"
              total={defect.totalIssues}
              items={defect.defectTypes.map((d) => ({ name: d.defectType, count: d.total, hint: `${d.closed} closed · ${d.carryForward} carry forward` }))}
            />
          </ChartCard>

          <ChartCard title="Company × Severity" subtitle={filtered ? compareNote : "Where the serious issues concentrate"} className="lg:col-span-7">
            <Heatmap
              rows={all.companySeverity.companies.map((c) => c.company)}
              columns={SEVERITY_ORDER}
              highlight={highlight}
              value={(r, c) => all.companySeverity.companies.find((x) => x.company === r)?.severityCounts[c as (typeof SEVERITY_ORDER)[number]] ?? 0}
              rowTotal={(r) => all.companySeverity.companies.find((x) => x.company === r)?.total ?? 0}
            />
          </ChartCard>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard title="Issue Status" subtitle="Current workflow status, excluding CRs">
            <RankedBars labelWidth="w-56" total={dist.totalIssues} items={dist.statusDistribution.map((s) => ({ name: s.name, count: s.count }))} />
          </ChartCard>
          <ChartCard title="Issues by Company" subtitle={compareNote}>
            <RankedBars
              labelWidth="w-28"
              total={all.dist.totalIssues}
              items={all.dist.companyDistribution.map((c) => ({
                name: c.name,
                count: c.count,
                color: !filtered || c.name === company ? CHART_COLORS.primary : "#c9d9ef",
              }))}
            />
          </ChartCard>
        </div>
      </PageGroup>

      <PageGroup title="Report Tables" description={filtered ? `Exact figures · ${company}` : "Exact figures for the monthly report"}>
        <Section
          title="Detailed Tables"
          description="All tables exclude Change Requests."
          actions={
            <Tabs
              variant="pill"
              size="sm"
              value={table}
              onChange={setTable}
              items={[
                { value: "sla", label: "SLA" },
                { value: "company", label: "Company Status" },
                { value: "defectType", label: "Defect Type" },
                { value: "severity", label: "Severity Status" },
                { value: "companySeverity", label: "Company × Severity" },
              ]}
            />
          }
        >
          {table === "sla" && <SLATable data={sla.severityBreakdown} />}
          {table === "company" && <CompanyStatusTable data={scoped.company.companies} />}
          {table === "defectType" && <DefectTypeTable data={defect.defectTypes} />}
          {table === "severity" && (
            <SeverityStatusTable
              data={severity.breakdown}
              grandTotal={severity.grandTotal}
              grandTotalClosed={severity.grandTotalClosed}
              grandTotalCarryForward={severity.grandTotalCarryForward}
            />
          )}
          {table === "companySeverity" && (
            <CompanySeverityTable
              data={scoped.companySeverity.companies}
              grandTotalBySeverity={scoped.companySeverity.grandTotalBySeverity}
              grandTotal={scoped.companySeverity.grandTotal}
            />
          )}
        </Section>
      </PageGroup>
    </div>
  );
}
