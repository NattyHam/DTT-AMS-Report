"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { ChartCard } from "@/components/ui/section";
import { Badge } from "@/components/ui/badge";
import { AXIS_TICK, CHART_COLORS } from "@/config/chart-theme";
import { analyzeDailyIssue } from "@/modules/dashboard/issue-trend/daily-issue-analysis";
import type { IssueTrendAnalysisResult } from "@/modules/dashboard/issue-trend/issue-trend-analysis";
import type { CSVRow } from "@/types/dataset";

const short = (date: string) => {
  const [, m, d] = date.split("-");
  return `${d}/${m}`;
};
const long = (date: string) => date.split("-").reverse().join("/");

function TrendTooltip({ active, payload }: { active?: boolean; payload?: { payload: { date: string; total: number } }[] }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs shadow-sm">
      <p className="font-medium text-ink">{long(p.date)}</p>
      <p className="text-zinc-600">{p.total} issues · click for details</p>
    </div>
  );
}

export default function TrendCard({ rows, trend }: { rows: CSVRow[]; trend: IssueTrendAnalysisResult }) {
  const [picked, setPicked] = useState<string | null>(null);
  const days = trend.dailyIssues;
  const selected = picked && days.some((d) => d.date === picked) ? picked : trend.peakDay?.date ?? null;
  const selectedIndex = days.findIndex((d) => d.date === selected);
  const day = useMemo(() => (selected ? analyzeDailyIssue(rows, selected) : null), [rows, selected]);

  // recharts 3 reports the hovered point as a label (the date) and a string index.
  const pickFromChart = (state: { activeLabel?: string | number; activeTooltipIndex?: number | string | null } | null) => {
    const label = state?.activeLabel;
    if (typeof label === "string" && days.some((d) => d.date === label)) {
      setPicked(label);
      return;
    }
    const index = Number(state?.activeTooltipIndex);
    if (Number.isInteger(index) && days[index]) setPicked(days[index].date);
  };
  const step = (delta: number) => {
    const next = days[selectedIndex + delta];
    if (next) setPicked(next.date);
  };

  return (
    <ChartCard
      title="Issues Created per Day"
      subtitle={`Click a day (or use ‹ ›) for its breakdown · ${trend.totalIssues.toLocaleString()} issues · avg ${trend.dailyAverage.toFixed(1)}/day · peak ${trend.peakDay ? `${trend.peakDay.total} on ${long(trend.peakDay.date)}` : "-"}`}
      className="lg:col-span-8"
    >
      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={trend.dailyIssues}
            margin={{ top: 6, right: 8, left: -20, bottom: 0 }}
            onClick={pickFromChart}
            style={{ cursor: "pointer" }}
          >
            <defs>
              <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={CHART_COLORS.primary} stopOpacity={0.18} />
                <stop offset="100%" stopColor={CHART_COLORS.primary} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
            <XAxis dataKey="date" tickFormatter={short} tick={AXIS_TICK} axisLine={{ stroke: CHART_COLORS.axis }} tickLine={false} minTickGap={24} />
            <YAxis allowDecimals={false} tick={AXIS_TICK} axisLine={false} tickLine={false} />
            <Tooltip content={<TrendTooltip />} cursor={{ stroke: CHART_COLORS.axis }} />
            {selected && <ReferenceLine x={selected} stroke={CHART_COLORS.highlight} strokeDasharray="3 3" />}
            <Area
              type="monotone"
              dataKey="total"
              stroke={CHART_COLORS.primary}
              strokeWidth={2}
              fill="url(#trendFill)"
              activeDot={{ r: 5, fill: CHART_COLORS.primary, stroke: "#fff", strokeWidth: 2, cursor: "pointer" }}
              dot={(props: { cx?: number; cy?: number; payload?: { date: string } }) =>
                props.payload?.date === selected ? (
                  <circle key="selected" cx={props.cx} cy={props.cy} r={5} fill={CHART_COLORS.highlight} stroke="#fff" strokeWidth={2} />
                ) : (
                  <g key={props.payload?.date} />
                )
              }
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {day && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 text-xs">
          <span className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => step(-1)}
              disabled={selectedIndex <= 0}
              aria-label="Previous day"
              className="rounded-md p-1 text-zinc-500 hover:bg-white hover:text-ink disabled:opacity-30"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="min-w-36 text-center font-semibold text-ink">
              {long(day.date)} · {day.totalIssues} issues
            </span>
            <button
              type="button"
              onClick={() => step(1)}
              disabled={selectedIndex >= days.length - 1}
              aria-label="Next day"
              className="rounded-md p-1 text-zinc-500 hover:bg-white hover:text-ink disabled:opacity-30"
            >
              <ChevronRight className="size-4" />
            </button>
          </span>
          <span className="flex flex-wrap items-center gap-1">
            {day.severityCounts.map((s) => (
              <Badge key={s.name}>{s.name} <span className="tabular-nums opacity-60">{s.total}</span></Badge>
            ))}
          </span>
          <span className="flex flex-wrap items-center gap-1 text-zinc-500">
            Top types:
            {day.defectTypes.slice(0, 3).map((t) => (
              <Badge key={t.name} tone="info">{t.name} <span className="tabular-nums opacity-60">{t.total}</span></Badge>
            ))}
          </span>
        </div>
      )}
    </ChartCard>
  );
}
