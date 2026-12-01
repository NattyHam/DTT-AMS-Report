
import type { SLASeverityBreakdown } from "@/modules/dashboard/sla/sla-analysis";

interface SLATableProps {
  data: SLASeverityBreakdown[];
}

const SLA_TARGETS = {
  "Sev 1": {
    response: "2 hours",
    resolution: "6 hours to restore service or provide workaround",
  },
  "Sev 2": {
    response: "4 business hours",
    resolution: "2 business days",
  },
  "Sev 3 - High": {
    response: "6 business hours",
    resolution: "4 business days",
  },
  "Sev 3 - Medium": {
    response: "1 business day",
    resolution: "6 business days",
  },
  "Sev 4": {
    response: "1 business day",
    resolution: "Next planned batch maintenance (≤15 business days)",
  },
} as const;

export default function SLATable({ data }: SLATableProps) {
  const grandTotal = data.reduce(
    (total, item) => ({
      totalIssues: total.totalIssues + item.totalIssues,
      withinSLA: total.withinSLA + item.withinSLA,
      beyondSLA: total.beyondSLA + item.beyondSLA,
    }),
    {
      totalIssues: 0,
      withinSLA: 0,
      beyondSLA: 0,
    }
  );

  const grandWithinPercentage =
    grandTotal.totalIssues > 0
      ? (grandTotal.withinSLA / grandTotal.totalIssues) * 100
      : 0;

  const grandBeyondPercentage =
    grandTotal.totalIssues > 0
      ? (grandTotal.beyondSLA / grandTotal.totalIssues) * 100
      : 0;

    const getWithinTotalPercentage = (value: number) =>
    grandTotal.totalIssues > 0
        ? (value / grandTotal.totalIssues) * 100
        : 0;

    const getBeyondTotalPercentage = (value: number) =>
    grandTotal.totalIssues > 0
        ? (value / grandTotal.totalIssues) * 100
        : 0;

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-lg border border-zinc-200">
        <table className="w-full min-w-[1100px] text-sm">
          <thead>
            <tr className="bg-zinc-50 text-left text-zinc-600">
              <th className="px-3 py-2 font-semibold">Severity</th>
              <th className="px-3 py-2 font-semibold">
                Resolution / Workaround Time (Target)
              </th>
              <th className="px-3 py-2 text-right font-semibold">
                Total Issues
              </th>
              <th className="px-3 py-2 text-right font-semibold">
                Within SLA
              </th>
              <th className="px-3 py-2 text-right font-semibold">
                % Within SLA
              </th>
              <th className="px-3 py-2 text-right font-semibold">
                Beyond SLA
              </th>
              <th className="px-3 py-2 text-right font-semibold">
                % Beyond SLA
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-zinc-100">
            {data.map((item) => (
              <tr key={item.severity} className="hover:bg-zinc-50">
                <td className="whitespace-nowrap px-3 py-2 font-medium text-zinc-800">
                  {item.severity}
                </td>

                <td className="px-3 py-2 text-zinc-600">
                  {SLA_TARGETS[item.severity].resolution}
                </td>

                <td className="px-3 py-2 text-right tabular-nums text-zinc-700">
                  {item.totalIssues.toLocaleString()}
                </td>

                <td className="px-3 py-2 text-right tabular-nums text-brand-700">
                  {item.withinSLA.toLocaleString()}
                </td>

                <td className="px-3 py-2 text-right tabular-nums text-brand-700">
                  {getWithinTotalPercentage(item.withinSLA).toFixed(2)}%
                </td>

                <td className="px-3 py-2 text-right tabular-nums text-red-800">
                  {item.beyondSLA.toLocaleString()}
                </td>

                <td className="px-3 py-2 text-right tabular-nums text-red-800">
                  {getBeyondTotalPercentage(item.beyondSLA).toFixed(2)}%
                </td>
              </tr>
            ))}
          </tbody>

          <tfoot>
            <tr className="border-t-2 border-zinc-200 bg-zinc-50 font-semibold">
              <td colSpan={2} className="px-3 py-2 text-zinc-800">
                Grand Total
              </td>

              <td className="px-3 py-2 text-right tabular-nums text-ink">
                {grandTotal.totalIssues.toLocaleString()}
              </td>

              <td className="px-3 py-2 text-right tabular-nums text-brand-700">
                {grandTotal.withinSLA.toLocaleString()}
              </td>

              <td className="px-3 py-2 text-right tabular-nums text-brand-700">
                {grandWithinPercentage.toFixed(2)}%
              </td>

              <td className="px-3 py-2 text-right tabular-nums text-red-800">
                {grandTotal.beyondSLA.toLocaleString()}
              </td>

              <td className="px-3 py-2 text-right tabular-nums text-red-800">
                {grandBeyondPercentage.toFixed(2)}%
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
