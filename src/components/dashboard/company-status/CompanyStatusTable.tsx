
import type { CompanyStatusBreakdown } from "@/modules/dashboard/company/company-status-analysis";

interface CompanyStatusTableProps {
  data: CompanyStatusBreakdown[];
}

export default function CompanyStatusTable({
  data,
}: CompanyStatusTableProps) {
  const grandTotal = data.reduce(
    (total, item) => ({
      total: total.total + item.total,
      closed: total.closed + item.closed,
      carryForward: total.carryForward + item.carryForward,
    }),
    {
      total: 0,
      closed: 0,
      carryForward: 0,
    }
  );

  const grandClosedPercentage =
    grandTotal.total > 0
      ? (grandTotal.closed / grandTotal.total) * 100
      : 0;

  const grandCarryForwardPercentage =
    grandTotal.total > 0
      ? (grandTotal.carryForward / grandTotal.total) * 100
      : 0;

  const getClosedTotalPercentage = (value: number) =>
    grandTotal.total > 0
      ? (value / grandTotal.total) * 100
      : 0;

  const getCarryForwardTotalPercentage = (value: number) =>
    grandTotal.total > 0
      ? (value / grandTotal.total) * 100
      : 0;

  return (
    <div className="space-y-3">
      {/* <div>
        <h3 className="text-base font-semibold text-zinc-800">
          Issue Statistics by Company
        </h3>
        <p className="text-sm text-zinc-500">
          Issue distribution by company and status.
        </p>
      </div> */}

      <div className="overflow-x-auto rounded-lg border border-zinc-200">
        <table className="w-full min-w-[900px] table-fixed text-sm">
          <thead>
            <tr className="bg-zinc-50 text-left text-zinc-600">
              <th className="px-3 py-2 font-semibold">Company</th>
              <th className="px-3 py-2 text-right font-semibold">
                Total Number
              </th>
              <th className="px-3 py-2 text-right font-semibold">
                Closed
              </th>
              <th className="px-3 py-2 text-right font-semibold">
                % Closed
              </th>
              <th className="px-3 py-2 text-right font-semibold">
                Carry Forward
              </th>
              <th className="px-3 py-2 text-right font-semibold">
                % Carry Forward
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-zinc-100">
            {data.map((item) => (
              <tr key={item.company} className="hover:bg-zinc-50">
                <td className="px-3 py-2 font-medium text-zinc-800">
                  {item.company}
                </td>

                <td className="px-3 py-2 text-right tabular-nums text-zinc-700">
                  {item.total.toLocaleString()}
                </td>

                <td className="px-3 py-2 text-right tabular-nums text-brand-700">
                  {item.closed.toLocaleString()}
                </td>

                <td className="px-3 py-2 text-right tabular-nums text-brand-700">
                  {getClosedTotalPercentage(item.closed).toFixed(2)}%
                </td>

                <td className="px-3 py-2 text-right tabular-nums text-amber-700">
                  {item.carryForward.toLocaleString()}
                </td>

                <td className="px-3 py-2 text-right tabular-nums text-amber-700">
                  {getCarryForwardTotalPercentage(item.carryForward).toFixed(2)}%
                </td>
              </tr>
            ))}
          </tbody>

          <tfoot>
            <tr className="border-t-2 border-zinc-200 bg-zinc-50 font-semibold">
              <td className="px-3 py-2 text-zinc-800">
                Grand Total
              </td>

              <td className="px-3 py-2 text-right tabular-nums text-zinc-800">
                {grandTotal.total.toLocaleString()}
              </td>

              <td className="px-3 py-2 text-right tabular-nums text-brand-700">
                {grandTotal.closed.toLocaleString()}
              </td>

              <td className="px-3 py-2 text-right tabular-nums text-brand-700">
                {grandClosedPercentage.toFixed(2)}%
              </td>

              <td className="px-3 py-2 text-right tabular-nums text-amber-700">
                {grandTotal.carryForward.toLocaleString()}
              </td>

              <td className="px-3 py-2 text-right tabular-nums text-amber-700">
                {grandCarryForwardPercentage.toFixed(2)}%
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
