import { CircleDashed } from "lucide-react";

import { Section } from "@/components/ui/section";
import { STATUS_COLORS } from "@/config/chart-theme";
import type { DatasetProfile } from "@/types/dataset";

interface MissingDataAnalysisProps {
  profile: DatasetProfile;
}

const PARTS = [
  { key: "expectedMissing", label: "Expected", color: STATUS_COLORS.good, text: "text-brand-700", hint: "Allowed by the row's status" },
  { key: "potentialIssues", label: "Potential Issue", color: STATUS_COLORS.critical, text: "text-red-800", hint: "Status says the value should be there" },
  { key: "unclassifiedMissing", label: "Unclassified", color: STATUS_COLORS.warning, text: "text-amber-700", hint: "No business rule covers it" },
] as const;

export default function MissingDataAnalysis({ profile }: MissingDataAnalysisProps) {
  const summary = profile.missingData;
  const columns = profile.missingAssessments
    .filter((item) => item.totalMissing > 0)
    .sort((a, b) => b.totalMissing - a.totalMissing);

  return (
    <Section
      icon={<CircleDashed className="size-4" />}
      title="Missing Values"
      description="Each empty cell is classified with the business rules: expected for its status, a potential issue, or unclassified."
      footnote={summary.rulesApplied.length > 0 ? `Rules applied: ${summary.rulesApplied.join(", ")}` : "No context rule could be applied (Status / Resolution Date columns not found)."}
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg bg-zinc-50 px-3 py-2.5">
          <p className="text-xs text-zinc-500">Empty Cells</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{summary.totalMissing.toLocaleString()}</p>
        </div>
        {PARTS.map((part) => (
          <div key={part.key} className="rounded-lg bg-zinc-50 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-xs text-zinc-500">
              <span className="size-2.5 rounded-sm" style={{ backgroundColor: part.color }} />
              {part.label}
            </p>
            <p className={`mt-1 text-xl font-semibold tabular-nums ${part.text}`}>
              {summary[part.key].toLocaleString()}
            </p>
            <p className="mt-0.5 text-[11px] leading-tight text-zinc-500">{part.hint}</p>
          </div>
        ))}
      </div>

      {columns.length === 0 ? (
        <p className="rounded-lg bg-brand-50 p-4 text-sm text-brand-700">No empty cells in this dataset.</p>
      ) : (
        <div className="space-y-3">
          <p className="text-sm font-medium text-zinc-800">By Column</p>
          {columns.map((item) => (
            <div key={item.columnName} className="grid grid-cols-[minmax(120px,200px)_1fr_auto] items-center gap-4">
              <span className="truncate text-sm text-zinc-700" title={item.columnName}>{item.columnName}</span>
              <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-full bg-zinc-100">
                {PARTS.map((part) =>
                  item[part.key] > 0 ? (
                    <div
                      key={part.key}
                      title={`${part.label}: ${item[part.key]}`}
                      style={{
                        width: `${(item[part.key] / profile.totalRows) * 100}%`,
                        backgroundColor: part.color,
                      }}
                    />
                  ) : null
                )}
              </div>
              <span className="text-right text-sm tabular-nums text-zinc-600">
                {item.totalMissing.toLocaleString()}
                <span className="text-zinc-400"> · {((item.totalMissing / profile.totalRows) * 100).toFixed(1)}%</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}
