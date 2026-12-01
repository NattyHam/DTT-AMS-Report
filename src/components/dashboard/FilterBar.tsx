"use client";

import { Building2, CalendarRange, X } from "lucide-react";

import { CARD } from "@/components/ui/section";
import { cn } from "@/lib/utils";
import type { MonthOption, Period } from "@/modules/dashboard/period/period-analysis";

export const ALL_COMPANIES = "__all__";

const SELECT =
  "rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm font-medium text-ink focus:border-brand-500 focus:outline-none";
const DATE = "rounded-lg border border-zinc-300 bg-white px-2 py-1 text-sm text-ink focus:border-brand-500 focus:outline-none";

interface FilterBarProps {
  companies: [string, number][];
  company: string;
  onCompany: (company: string) => void;
  months: MonthOption[];
  bounds: { min: string; max: string } | null;
  period: Period;
  onPeriod: (period: Period) => void;
  scopedCount: number;
  totalCount: number;
}

export default function FilterBar({
  companies,
  company,
  onCompany,
  months,
  bounds,
  period,
  onPeriod,
  scopedCount,
  totalCount,
}: FilterBarProps) {
  const periodValue = period.kind === "month" ? `m:${period.month}` : period.kind;
  const active = company !== ALL_COMPANIES || period.kind !== "all";

  return (
    <div className={cn("sticky top-[49px] z-10 flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5", CARD)}>
      {/* Period */}
      <label className="flex items-center gap-2">
        <span className="flex items-center gap-1.5 text-sm font-medium text-ink">
          <CalendarRange className="size-4 text-brand-600" /> Period
        </span>
        <select
          value={periodValue}
          onChange={(e) => {
            const v = e.target.value;
            if (v === "all") onPeriod({ kind: "all" });
            else if (v === "range") onPeriod({ kind: "range", from: bounds?.min ?? "", to: bounds?.max ?? "" });
            else onPeriod({ kind: "month", month: v.slice(2) });
          }}
          className={SELECT}
        >
          <option value="all">All months</option>
          {months.map((m) => (
            <option key={m.key} value={`m:${m.key}`}>{m.label} ({m.count})</option>
          ))}
          <option value="range">Custom date range…</option>
        </select>
      </label>

      {period.kind === "range" && (
        <span className="flex items-center gap-1.5 text-sm text-zinc-600">
          <input
            type="date"
            value={period.from}
            min={bounds?.min}
            max={period.to || bounds?.max}
            onChange={(e) => onPeriod({ ...period, from: e.target.value })}
            className={DATE}
            aria-label="From date"
          />
          to
          <input
            type="date"
            value={period.to}
            min={period.from || bounds?.min}
            max={bounds?.max}
            onChange={(e) => onPeriod({ ...period, to: e.target.value })}
            className={DATE}
            aria-label="To date"
          />
        </span>
      )}

      <span className="hidden h-6 w-px bg-zinc-200 sm:block" />

      {/* Company */}
      <label className="flex items-center gap-2">
        <span className="flex items-center gap-1.5 text-sm font-medium text-ink">
          <Building2 className="size-4 text-brand-600" /> Company
        </span>
        <select value={company} onChange={(e) => onCompany(e.target.value)} className={SELECT}>
          <option value={ALL_COMPANIES}>All companies</option>
          {companies.map(([name, count]) => (
            <option key={name} value={name}>{name} ({count})</option>
          ))}
        </select>
      </label>

      <span className="ml-auto flex items-center gap-3 text-xs text-zinc-500">
        <span>
          <span className="font-semibold tabular-nums text-ink">{scopedCount.toLocaleString()}</span> of{" "}
          {totalCount.toLocaleString()} rows
        </span>
        {active && (
          <button
            type="button"
            onClick={() => {
              onCompany(ALL_COMPANIES);
              onPeriod({ kind: "all" });
            }}
            className="inline-flex items-center gap-1 font-medium text-zinc-500 hover:text-ink"
          >
            <X className="size-3.5" /> Reset filters
          </button>
        )}
      </span>
    </div>
  );
}
