
import {
  SEVERITY_ORDER,
  type SeverityCategory,
} from "@/modules/dashboard/sla/sla-analysis";

import type {
  CompanySeverityBreakdown,
} from "@/modules/dashboard/company-severity/company-severity-analysis";

interface CompanySeverityTableProps {
  data: CompanySeverityBreakdown[];
  grandTotalBySeverity: Record<SeverityCategory, number>;
  grandTotal: number;
}

export default function CompanySeverityTable({
  data,
  grandTotalBySeverity,
  grandTotal,
}: CompanySeverityTableProps) {
  const formatNumber = (value: number) =>
    value.toLocaleString();

  return (
    <div className="w-full overflow-x-auto rounded-lg border border-zinc-200 bg-white">
      <table className="w-full min-w-[850px] text-sm">
        <thead>
          <tr className="border-b border-zinc-200 bg-zinc-100 text-left text-zinc-700">
            <th className="px-3 py-2 font-semibold">
              Company
            </th>

            {SEVERITY_ORDER.map((severity) => (
              <th
                key={severity}
                className="px-3 py-2 text-right font-semibold"
              >
                {severity}
              </th>
            ))}

            <th className="px-3 py-2 text-right font-semibold">
              Total
            </th>
          </tr>
        </thead>

        <tbody>
          {data.map((company) => (
            <tr
              key={company.company}
              className="border-b border-zinc-100 transition-colors hover:bg-zinc-50"
            >
              <td className="px-3 py-2 font-medium text-zinc-700">
                {company.company}
              </td>

              {SEVERITY_ORDER.map((severity) => (
                <td
                  key={severity}
                  className="px-3 py-2 text-right text-zinc-600"
                >
                  {formatNumber(
                    company.severityCounts[severity]
                  )}
                </td>
              ))}

              <td className="px-3 py-2 text-right font-semibold text-zinc-800">
                {formatNumber(company.total)}
              </td>
            </tr>
          ))}
        </tbody>

        <tfoot>
          <tr className="bg-zinc-100 font-semibold text-zinc-800">
            <td className="px-3 py-2">
              Grand Total
            </td>

            {SEVERITY_ORDER.map((severity) => (
              <td
                key={severity}
                className="px-3 py-2 text-right"
              >
                {formatNumber(
                  grandTotalBySeverity[severity]
                )}
              </td>
            ))}

            <td className="px-3 py-2 text-right">
              {formatNumber(grandTotal)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
