
import type { SeverityStatusBreakdown } from "@/modules/dashboard/severity-status/severity-status-analysis";

interface SeverityStatusTableProps {
  data: SeverityStatusBreakdown[];
  grandTotal: number;
  grandTotalClosed: number;
  grandTotalCarryForward: number;
}

export default function SeverityStatusTable({
  data,
  grandTotal,
  grandTotalClosed,
  grandTotalCarryForward,
}: SeverityStatusTableProps) {
  const formatNumber = (value: number) =>
    value.toLocaleString();

  const formatPercentage = (value: number) =>
    `${value.toFixed(2)}%`;

  const grandTotalClosedPercentage = grandTotal
    ? (grandTotalClosed / grandTotal) * 100
    : 0;

  const grandTotalCarryForwardPercentage = grandTotal
    ? (grandTotalCarryForward / grandTotal) * 100
    : 0;

  return (
    <div className="w-full overflow-x-auto rounded-lg border border-zinc-200 bg-white">
      <table className="w-full min-w-[750px] text-sm">
        <thead>
          <tr className="border-b border-zinc-200 bg-zinc-50 text-left text-zinc-600">
            <th className="px-3 py-2 font-semibold">
              Severity
            </th>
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

        <tbody>
          {data.map((item) => (
            <tr
              key={item.severity}
              className="border-b border-zinc-100 transition-colors hover:bg-zinc-50"
            >
              <td className="px-3 py-2 font-medium text-zinc-700">
                {item.severity}
              </td>

              <td className="px-3 py-2 text-right font-medium text-zinc-800">
                {formatNumber(item.total)}
              </td>

              <td className="px-3 py-2 text-right text-brand-700">
                {formatNumber(item.closed)}
              </td>

              <td className="px-3 py-2 text-right text-brand-700">
                {formatPercentage(item.closedPercentage)}
              </td>

              <td className="px-3 py-2 text-right text-amber-700">
                {formatNumber(item.carryForward)}
              </td>

              <td className="px-3 py-2 text-right text-amber-700">
                {formatPercentage(item.carryForwardPercentage)}
              </td>
            </tr>
          ))}
        </tbody>

        <tfoot>
          <tr className="bg-zinc-100 font-semibold text-zinc-800">
            <td className="px-3 py-2">
              Grand Total
            </td>

            <td className="px-3 py-2 text-right">
              {formatNumber(grandTotal)}
            </td>

            <td className="px-3 py-2 text-right text-brand-700">
              {formatNumber(grandTotalClosed)}
            </td>

            <td className="px-3 py-2 text-right text-brand-700">
              {formatPercentage(grandTotalClosedPercentage)}
            </td>

            <td className="px-3 py-2 text-right text-amber-700">
              {formatNumber(grandTotalCarryForward)}
            </td>

            <td className="px-3 py-2 text-right text-amber-700">
              {formatPercentage(grandTotalCarryForwardPercentage)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
