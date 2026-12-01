"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { ChartCard, Legend } from "@/components/ui/section";
import { AXIS_TICK, CHART_COLORS, SEVERITY_COLORS } from "@/config/chart-theme";
import { cn } from "@/lib/utils";
import type { MonthSummary } from "@/modules/dashboard/period/period-analysis";
import { SEVERITIES } from "@/modules/domain/defect-domain";

/** Two percentage lines share one 0-100% axis, so no dual axis is needed. */
const RATE_COLORS = { compliance: "#3a7fd6", closed: "#6a4ce2" };

interface KpiRow {
  label: string;
  value: (m: MonthSummary) => number | null;
  format: (v: number) => string;
  /** true = higher is better, false = lower is better, null = neutral. */
  higherIsBetter: boolean | null;
  unit?: "pts";
}

const KPIS: KpiRow[] = [
  { label: "Issues (excl. CR)", value: (m) => m.total, format: String, higherIsBetter: false },
  { label: "Sev 1 + Sev 2", value: (m) => m.highSev, format: String, higherIsBetter: false },
  { label: "SLA Compliance", value: (m) => m.compliance, format: (v) => `${v.toFixed(1)}%`, higherIsBetter: true, unit: "pts" },
  { label: "Beyond SLA", value: (m) => m.beyond, format: String, higherIsBetter: false },
  { label: "Closed Rate", value: (m) => m.closedPct, format: (v) => `${v.toFixed(1)}%`, higherIsBetter: true, unit: "pts" },
  { label: "Carry Forward", value: (m) => m.carryForward, format: String, higherIsBetter: false },
  { label: "Still Open", value: (m) => m.open, format: String, higherIsBetter: false },
  { label: "Median Resolution (bd)", value: (m) => m.medianResolutionDays, format: (v) => v.toFixed(1), higherIsBetter: false },
  { label: "Change Requests", value: (m) => m.crs, format: String, higherIsBetter: null },
];

export function deltaOf(current: number | null, previous: number | null, higherIsBetter: boolean | null, unit?: "pts") {
  if (current === null || previous === null) return null;
  const diff = current - previous;
  const direction = Math.abs(diff) < 0.05 ? ("flat" as const) : diff > 0 ? ("up" as const) : ("down" as const);
  const text = unit === "pts"
    ? `${diff >= 0 ? "+" : ""}${diff.toFixed(1)} pts`
    : `${diff >= 0 ? "+" : ""}${Number.isInteger(diff) ? diff : diff.toFixed(1)}${previous ? ` (${diff >= 0 ? "+" : ""}${((diff / previous) * 100).toFixed(0)}%)` : ""}`;
  const good = higherIsBetter === null || direction === "flat" ? null : (diff > 0) === higherIsBetter;
  return { text, direction, good };
}

export default function MonthlyComparison({
  months,
  selected,
  scopeLabel,
  layout = "dashboard",
}: {
  months: MonthSummary[];
  /** Month key picked in the period filter; compared with the month before it. */
  selected: string | null;
  scopeLabel: string;
  /** "report" keeps two fixed columns so screen and paper (narrower) lay out the same. */
  layout?: "dashboard" | "report";
}) {
  const report = layout === "report";
  const focusIndex = selected ? months.findIndex((m) => m.key === selected) : months.length - 1;
  const focus = months[focusIndex];
  const previous = focusIndex > 0 ? months[focusIndex - 1] : null;

  const chartData = months.map((m) => ({ ...m, ...m.bySeverity }));

  return (
    <div className="space-y-4">
      <div className={cn("grid gap-4", report ? "grid-cols-2" : "lg:grid-cols-12")}>
        <ChartCard title="Issues per Month" subtitle={`By severity · excluding CRs · ${scopeLabel}`} className={cn("avoid-break", !report && "lg:col-span-7")}>
          <Legend items={[...SEVERITIES].map((s) => ({ label: s, color: SEVERITY_COLORS[s] }))} />
          <div className="mt-3 h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 16, right: 8, left: -20, bottom: 0 }} barCategoryGap="28%">
                <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
                <XAxis dataKey="label" tick={AXIS_TICK} axisLine={{ stroke: CHART_COLORS.axis }} tickLine={false} />
                <YAxis allowDecimals={false} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: "rgba(0,0,0,0.04)" }}
                  contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: "#e4e4e7" }}
                />
                {SEVERITIES.map((s, i) => (
                  <Bar
                    key={s}
                    dataKey={s}
                    stackId="sev"
                    fill={SEVERITY_COLORS[s]}
                    stroke="#fff"
                    strokeWidth={1}
                    radius={i === SEVERITIES.length - 1 ? [4, 4, 0, 0] : 0}
                    label={
                      i === SEVERITIES.length - 1
                        ? (props: { x?: number | string; y?: number | string; width?: number | string; index?: number }) => (
                            <text
                              x={Number(props.x) + Number(props.width) / 2}
                              y={Number(props.y) - 5}
                              textAnchor="middle"
                              fontSize={11}
                              fontWeight={600}
                              fill={CHART_COLORS.text}
                            >
                              {chartData[props.index ?? 0]?.total}
                            </text>
                          )
                        : undefined
                    }
                  >
                    {chartData.map((m) => (
                      <Cell key={m.key} fillOpacity={selected && m.key !== selected ? 0.35 : 1} />
                    ))}
                  </Bar>
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="SLA Compliance & Closed Rate" subtitle="Percent per month" className={cn("avoid-break", !report && "lg:col-span-5")}>
          <Legend
            items={[
              { label: "SLA Compliance", color: RATE_COLORS.compliance, value: focus?.compliance !== null && focus ? `${focus.compliance!.toFixed(1)}%` : undefined },
              { label: "Closed Rate", color: RATE_COLORS.closed, value: focus?.closedPct !== null && focus ? `${focus.closedPct!.toFixed(1)}%` : undefined },
            ]}
          />
          <div className="mt-3 h-52">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={months} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
                <XAxis dataKey="label" tick={AXIS_TICK} axisLine={{ stroke: CHART_COLORS.axis }} tickLine={false} />
                <YAxis domain={[(min: number) => Math.max(0, Math.floor(min / 10) * 10 - 10), 100]} tickFormatter={(v) => `${v}%`} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v) => `${Number(v).toFixed(1)}%`}
                  contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: "#e4e4e7" }}
                />
                <Line type="monotone" dataKey="compliance" name="SLA Compliance" stroke={RATE_COLORS.compliance} strokeWidth={2} dot={{ r: 4, fill: RATE_COLORS.compliance, stroke: "#fff", strokeWidth: 2 }} />
                <Line type="monotone" dataKey="closedPct" name="Closed Rate" stroke={RATE_COLORS.closed} strokeWidth={2} dot={{ r: 4, fill: RATE_COLORS.closed, stroke: "#fff", strokeWidth: 2 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      <ChartCard
        className="avoid-break"
        title="Month-over-Month KPIs"
        subtitle={
          previous && focus
            ? `Change = ${focus.label} vs ${previous.label}. Green = better, red = worse.`
            : "Pick a month that has a previous month to see the change."
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-[11px] uppercase tracking-wide text-zinc-500">
                <th className="py-2 pr-4 text-left font-semibold">KPI</th>
                {months.map((m) => (
                  <th key={m.key} className={cn("px-3 py-2 text-right font-semibold", m.key === focus?.key && "bg-brand-50 text-brand-800")}>
                    {m.label}
                  </th>
                ))}
                <th className="py-2 pl-3 text-right font-semibold">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {KPIS.map((kpi) => {
                const d = focus && previous ? deltaOf(kpi.value(focus), kpi.value(previous), kpi.higherIsBetter, kpi.unit) : null;
                return (
                  <tr key={kpi.label} className="hover:bg-zinc-50">
                    <td className="py-2 pr-4 font-medium text-zinc-700">{kpi.label}</td>
                    {months.map((m) => {
                      const v = kpi.value(m);
                      return (
                        <td key={m.key} className={cn("px-3 py-2 text-right tabular-nums text-ink", m.key === focus?.key && "bg-brand-50 font-semibold")}>
                          {v === null ? "-" : kpi.format(v)}
                        </td>
                      );
                    })}
                    <td className="py-2 pl-3 text-right">
                      {d ? (
                        <span
                          className={cn(
                            "rounded px-1.5 py-0.5 text-xs font-semibold tabular-nums",
                            d.good === null ? "bg-zinc-100 text-zinc-600" : d.good ? "bg-[#e3f5ee] text-[#11855e]" : "bg-[#fbe7e5] text-[#c22f25]"
                          )}
                        >
                          {d.direction === "up" ? "▲" : d.direction === "down" ? "▼" : "■"} {d.text}
                        </span>
                      ) : (
                        <span className="text-zinc-400">-</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </ChartCard>
    </div>
  );
}
