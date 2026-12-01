
import type { DefectTypeBreakdown } from "@/modules/dashboard/defect-type/defect-type-analysis";

interface DefectTypeTableProps {
  data: DefectTypeBreakdown[];
}

export default function DefectTypeTable({
  data,
}: DefectTypeTableProps) {
  // Sort by Defect Type number (1–18)
  const sortedData = [...data].sort((a, b) => {
    const numberA = Number(a.defectType.match(/^\d+/)?.[0] ?? 999);
    const numberB = Number(b.defectType.match(/^\d+/)?.[0] ?? 999);

    return numberA - numberB;
  });

  const grandTotal = sortedData.reduce(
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

  // Calculate percentages using Grand Total as denominator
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
          Number of Total Issues by Defect Type and Issue Status
        </h3>
        <p className="text-sm text-zinc-500">
          Issue distribution by defect type and status, excluding Change Requests.
        </p>
      </div> */}

      <div className="overflow-x-auto rounded-lg border border-zinc-200">
        <table className="w-full min-w-[900px] table-fixed text-sm">
          <colgroup>
            <col className="w-[28%]" />
            <col className="w-[15%]" />
            <col className="w-[12%]" />
            <col className="w-[12%]" />
            <col className="w-[12%]" />
            <col className="w-[12%]" />
          </colgroup>

          <thead>
            <tr className="bg-zinc-50 text-left text-zinc-600">
              <th className="px-3 py-2 font-semibold">
                Defect Type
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

          <tbody className="divide-y divide-zinc-100">
            {sortedData.map((item) => (
              <tr key={item.defectType} className="hover:bg-zinc-50">
                <td className="px-3 py-2 font-medium text-zinc-800">
                  {item.defectType}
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
