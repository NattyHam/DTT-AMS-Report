"use client";

import { useMemo } from "react";
import { Loader2, Play, RotateCw, Sparkles, Square } from "lucide-react";

import { Section } from "@/components/ui/section";
import { StatTile } from "@/components/ui/stat-tile";
import { useWorkspace } from "@/components/workspace/workspace-context";
import { STATUS_COLORS } from "@/config/chart-theme";
import {
  CONTENT_CHECK_BATCH_SIZE,
  RESOLUTION_VERDICTS,
  type ResolutionVerdict,
} from "@/modules/ai/content-check";
import { canonicalDefectType } from "@/modules/domain/defect-domain";

const VERDICT_STYLE: Record<ResolutionVerdict, { label: string; color: string; hint: string }> = {
  valid: { label: "Valid", color: STATUS_COLORS.good, hint: "Concrete and fits the problem" },
  weak: { label: "Too Vague", color: "#e9b949", hint: "On topic but unclear what was done" },
  not_resolution: { label: "Not a Resolution", color: STATUS_COLORS.warning, hint: "Placeholder or wrong role" },
  unrelated: { label: "Unrelated", color: STATUS_COLORS.critical, hint: "Addresses a different problem" },
  pending: { label: "Pending", color: "#d4d4d8", hint: "Empty because the issue is still open" },
};

const VERDICT_ORDER: ResolutionVerdict[] = ["valid", "weak", "not_resolution", "unrelated", "pending"];

function VerdictBar({ label, counts, total }: { label: string; counts: Record<ResolutionVerdict, number>; total: number }) {
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-sm">
        <span className="font-medium text-zinc-800">{label}</span>
        <span className="text-zinc-500">{total.toLocaleString()} rows reviewed</span>
      </div>
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full bg-zinc-100">
        {VERDICT_ORDER.map((v) =>
          counts[v] > 0 ? (
            <div
              key={v}
              title={`${VERDICT_STYLE[v].label}: ${counts[v]} rows`}
              style={{ width: `${(counts[v] / total) * 100}%`, backgroundColor: VERDICT_STYLE[v].color }}
            />
          ) : null
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-600">
        {VERDICT_ORDER.map((v) => (
          <span key={v} className="inline-flex items-center gap-1.5" title={VERDICT_STYLE[v].hint}>
            <span className="size-2.5 rounded-sm" style={{ backgroundColor: VERDICT_STYLE[v].color }} />
            {VERDICT_STYLE[v].label}
            <span className="tabular-nums text-ink">{counts[v]}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export default function AIContentCheckPanel({ onOpenPreview }: { onOpenPreview: () => void }) {
  const { rowItems, checkResults, check, runCheck, cancelCheck } = useWorkspace();

  const summary = useMemo(() => {
    const empty = () =>
      Object.fromEntries(RESOLUTION_VERDICTS.map((v) => [v, 0])) as Record<ResolutionVerdict, number>;
    const immediate = empty();
    const longTerm = empty();
    let reviewed = 0;
    let typeMismatch = 0;
    let severity = 0;
    let unclearDescription = 0;
    let inconsistent = 0;
    const pairs = new Map<string, { from: string; to: string; count: number }>();

    rowItems.forEach((item) => {
      const r = checkResults.get(item.id);
      if (!r) return;
      reviewed += 1;
      immediate[r.immediate.verdict] += 1;
      longTerm[r.longTerm.verdict] += 1;
      if (r.severity.verdict === "too_high" || r.severity.verdict === "too_low") severity += 1;
      if (r.description && r.description.verdict !== "clear") unclearDescription += 1;
      if (r.coherence?.verdict === "inconsistent") inconsistent += 1;
      if (r.defectType.verdict === "mismatch") {
        typeMismatch += 1;
        const from = canonicalDefectType(item.defectType) ?? (item.defectType || "(empty)");
        const to = r.defectType.suggested ?? "Unclear";
        const key = `${from}→${to}`;
        const pair = pairs.get(key) ?? { from, to, count: 0 };
        pair.count += 1;
        pairs.set(key, pair);
      }
    });

    const resolutionIssues = (c: Record<ResolutionVerdict, number>) => c.weak + c.unrelated + c.not_resolution;

    return {
      reviewed,
      immediate,
      longTerm,
      typeMismatch,
      severity,
      unclearDescription,
      inconsistent,
      immediateIssues: resolutionIssues(immediate),
      longTermIssues: resolutionIssues(longTerm),
      pairs: [...pairs.values()].sort((a, b) => b.count - a.count).slice(0, 8),
    };
  }, [rowItems, checkResults]);

  const remaining = check.total - check.checked;
  const running = check.status === "running";
  const percent = check.total ? Math.floor((check.checked / check.total) * 100) : 0;

  const action = running ? (
    <button
      type="button"
      onClick={cancelCheck}
      className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
    >
      <Square className="size-3.5" /> Stop
    </button>
  ) : remaining > 0 ? (
    <button
      type="button"
      onClick={runCheck}
      className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700"
    >
      {check.checked > 0 ? <RotateCw className="size-4" /> : <Play className="size-4" />}
      {check.checked > 0 ? `Continue (${remaining} left)` : "Run AI review"}
    </button>
  ) : null;

  return (
    <Section
      icon={<Sparkles className="size-4 text-brand-600" />}
      title="AI Content Review"
      description="Checks whether Defect Type fits the description and resolutions, Severity fits the impact, the resolutions are real resolutions, the description is specific, and the row tells one consistent story."
      actions={action}
    >
      {/* Status */}
      {(running || check.checked > 0) && (
        <div>
          <div className="mb-1.5 flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 text-zinc-700">
              {running && <Loader2 className="size-4 animate-spin text-brand-600" />}
              {running ? "Reviewing rows..." : remaining > 0 ? "Partially reviewed" : "Review complete"}
            </span>
            <span className="tabular-nums text-zinc-500">
              {check.checked}/{check.total} unique rows · {percent}%
              {check.model && ` · ${check.model}`}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-zinc-100">
            <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${percent}%` }} />
          </div>
        </div>
      )}

      {check.status === "error" && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <p className="font-medium">The AI review stopped.</p>
          <p className="mt-1 break-words">{check.error}</p>
          <p className="mt-1 text-red-800">Results so far are kept. Press Continue to resume from where it stopped.</p>
        </div>
      )}

      {check.checked === 0 && !running && (
        <div className="rounded-lg bg-zinc-50 p-4 text-sm text-zinc-600">
          <p>
            {rowItems.length.toLocaleString()} rows contain {check.total.toLocaleString()} unique combinations
            of description, type, severity and resolutions. Each combination is reviewed once, in{" "}
            {Math.ceil(check.total / CONTENT_CHECK_BATCH_SIZE)} requests of up to {CONTENT_CHECK_BATCH_SIZE}.
          </p>
          <p className="mt-2 text-zinc-500">
            Sent to the AI provider: Defect Description, Defect Type, Severity, Status, Immediate and
            Long Term Resolutions. Results are cached in this browser, so re-uploading the same file is instant.
          </p>
        </div>
      )}

      {/* Results */}
      {summary.reviewed > 0 && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <StatTile label="Defect Type Mismatch" value={summary.typeMismatch} tone={summary.typeMismatch ? "warning" : "good"} hint="rows where the type does not fit" />
            <StatTile label="Severity Questioned" value={summary.severity} tone={summary.severity ? "warning" : "good"} hint="impact looks higher or lower" />
            <StatTile label="Immediate Resolution" value={summary.immediateIssues} tone={summary.immediateIssues ? "bad" : "good"} hint="vague, unrelated or not a fix" />
            <StatTile label="Long-Term Resolution" value={summary.longTermIssues} tone={summary.longTermIssues ? "bad" : "good"} hint="vague, unrelated or not preventive" />
            <StatTile label="Unclear Description" value={summary.unclearDescription} tone={summary.unclearDescription ? "warning" : "good"} hint="too general to reproduce or classify" />
            <StatTile label="Inconsistent Content" value={summary.inconsistent} tone={summary.inconsistent ? "bad" : "good"} hint="description, resolutions and status disagree" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-5">
              <VerdictBar label="Immediate Resolutions" counts={summary.immediate} total={summary.reviewed} />
              <VerdictBar label="Long Term Resolutions" counts={summary.longTerm} total={summary.reviewed} />
            </div>

            <div>
              <p className="mb-2 text-sm font-medium text-zinc-800">Most Common Defect Type Corrections</p>
              {summary.pairs.length === 0 ? (
                <p className="rounded-lg bg-zinc-50 p-4 text-sm text-zinc-500">No Defect Type mismatches found.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-zinc-500">
                    <tr>
                      <th className="pb-2 font-medium">Recorded</th>
                      <th className="pb-2 font-medium">AI Suggests</th>
                      <th className="pb-2 text-right font-medium">Rows</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {summary.pairs.map((p) => (
                      <tr key={`${p.from}${p.to}`}>
                        <td className="py-2 pr-3 text-zinc-700">{p.from}</td>
                        <td className="py-2 pr-3 font-medium text-brand-700">{p.to}</td>
                        <td className="py-2 text-right tabular-nums">{p.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          <button type="button" onClick={onOpenPreview} className="text-sm font-medium text-brand-700 hover:underline">
            See every flagged row in Data Preview →
          </button>
        </>
      )}
    </Section>
  );
}
