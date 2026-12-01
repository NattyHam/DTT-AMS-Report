"use client";

import { Fragment, useMemo, useState } from "react";
import { ChevronRight, Columns3 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Section } from "@/components/ui/section";
import { cn } from "@/lib/utils";
import { isMissing } from "@/modules/profiling/missing-values";
import {
  COLUMNS,
  DEFECT_TYPES,
  SEVERITIES,
  STATUSES,
  canonicalDefectType,
  toSeverity,
} from "@/modules/domain/defect-domain";
import type { CSVRow, DatasetProfile } from "@/types/dataset";

/** Columns with a fixed list of allowed values, and how to map a raw value onto that list. */
const DOMAINS: Record<string, { allowed: readonly string[]; match: (v: string) => string | null }> = {
  [COLUMNS.severity]: { allowed: SEVERITIES, match: toSeverity },
  [COLUMNS.status]: {
    allowed: STATUSES,
    match: (v) => STATUSES.find((s) => s.split("_")[0] === v.trim().split("_")[0]) ?? null,
  },
  [COLUMNS.defectType]: { allowed: DEFECT_TYPES, match: canonicalDefectType },
  [COLUMNS.sla]: {
    allowed: ["Within", "Beyond"],
    match: (v) => ["Within", "Beyond"].find((s) => s.toLowerCase() === v.trim().toLowerCase()) ?? null,
  },
  [COLUMNS.carryForward]: {
    allowed: ["Closed", "Carry Forward"],
    match: (v) => ["Closed", "Carry Forward"].find((s) => s.toLowerCase() === v.trim().toLowerCase()) ?? null,
  },
};

interface ValueCoverage {
  values: { value: string; count: number; known: boolean }[];
  unused: string[];
  unknownCount: number;
}

function coverage(rows: CSVRow[], column: string): ValueCoverage | null {
  const counts = new Map<string, number>();
  rows.forEach((row) => {
    const v = row[column];
    if (!isMissing(v)) counts.set((v as string).trim(), (counts.get((v as string).trim()) ?? 0) + 1);
  });

  const domain = DOMAINS[column];
  if (!domain && counts.size > 40) return null;

  const used = new Set<string>();
  const values = [...counts]
    .map(([value, count]) => {
      const match = domain?.match(value) ?? null;
      if (match) used.add(match);
      return { value, count, known: domain ? match !== null : true };
    })
    .sort((a, b) => b.count - a.count);

  return {
    values,
    unused: domain ? domain.allowed.filter((a) => !used.has(a)) : [],
    unknownCount: values.filter((v) => !v.known).length,
  };
}

export default function ColumnProfile({ profile, rows }: { profile: DatasetProfile; rows: CSVRow[] }) {
  const [open, setOpen] = useState<string | null>(null);

  const coverages = useMemo(
    () => new Map(profile.columns.map((c) => [c.name, coverage(rows, c.name)])),
    [profile, rows]
  );

  return (
    <Section
      icon={<Columns3 className="size-4" />}
      title="Column Profile"
      description="Type, completeness and values of every column. Expand a row to see its values; for fixed-list columns, unused and unexpected values are marked."
      bodyClassName="p-0"
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="w-8 px-4 py-2" />
              <th className="px-4 py-2 font-medium">Column</th>
              <th className="px-4 py-2 font-medium">Type</th>
              <th className="px-4 py-2 font-medium">Filled</th>
              <th className="px-4 py-2 text-right font-medium">Unique</th>
              <th className="px-4 py-2 font-medium">Values</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {profile.columns.map((column) => {
              const cov = coverages.get(column.name) ?? null;
              const isOpen = open === column.name;
              const filled = 100 - column.missingPercentage;
              const domain = DOMAINS[column.name];

              return (
                <Fragment key={column.name}>
                  <tr
                    className={cn("align-middle", cov && "cursor-pointer hover:bg-zinc-50")}
                    onClick={() => cov && setOpen(isOpen ? null : column.name)}
                  >
                    <td className="px-4 py-2 text-zinc-400">
                      {cov && <ChevronRight className={cn("size-4 transition-transform", isOpen && "rotate-90")} />}
                    </td>
                    <td className="px-4 py-2 font-medium text-zinc-800">{column.name}</td>
                    <td className="px-4 py-2"><Badge>{column.type}</Badge></td>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-zinc-100">
                          <div className="h-full rounded-full bg-zinc-700" style={{ width: `${filled}%` }} />
                        </div>
                        <span className="tabular-nums text-zinc-600">{filled.toFixed(1)}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums text-zinc-700">{column.uniqueCount.toLocaleString()}</td>
                    <td className="px-4 py-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {domain && cov && cov.unknownCount === 0 && cov.unused.length === 0 && <Badge tone="good">All values valid</Badge>}
                        {cov && cov.unknownCount > 0 && <Badge tone="error">{cov.unknownCount} unexpected</Badge>}
                        {cov && cov.unused.length > 0 && <Badge tone="info">{cov.unused.length} of {domain?.allowed.length} unused</Badge>}
                        {!domain && (
                          <span className="max-w-md truncate text-zinc-500">
                            {column.sampleValues.slice(0, 3).join(" · ") || "—"}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>

                  {isOpen && cov && (
                    <tr className="bg-zinc-50/60">
                      <td />
                      <td colSpan={5} className="px-4 pb-5 pt-2">
                        <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
                          <div>
                            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">Values in the File</p>
                            <div className="flex flex-wrap gap-1.5">
                              {cov.values.map((v) => (
                                <Badge key={v.value} tone={v.known ? "neutral" : "error"} title={v.known ? undefined : "Not in the allowed list"}>
                                  {v.value}
                                  <span className="tabular-nums opacity-60">{v.count}</span>
                                </Badge>
                              ))}
                            </div>
                          </div>
                          {domain && (
                            <div>
                              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">Allowed but Not Used</p>
                              {cov.unused.length === 0 ? (
                                <p className="text-sm text-zinc-500">Every allowed value appears.</p>
                              ) : (
                                <div className="flex flex-wrap gap-1.5">
                                  {cov.unused.map((u) => <Badge key={u} tone="info">{u}</Badge>)}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
