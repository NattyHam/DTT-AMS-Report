"use client";

import { RotateCcw } from "lucide-react";

import { useWorkspace } from "@/components/workspace/workspace-context";
import { COLUMNS } from "@/modules/domain/defect-domain";

import { LevelTag } from "./warning-tag";

/** Warnings the user dismissed in this dataset, with the reason, and a way to bring each back. */
export default function DismissedList() {
  const { rows, dismissed, restoreWarning } = useWorkspace();

  if (dismissed.length === 0) {
    return (
      <div className="border-t border-zinc-100 py-16 text-center">
        <p className="font-medium text-zinc-800">No dismissed warnings</p>
        <p className="mt-1 text-sm text-zinc-500">
          Use Dismiss under a warning when it is not a real problem. You give a reason, and it no longer counts.
        </p>
      </div>
    );
  }

  const sorted = [...dismissed].sort((a, b) => a.warning.rowIndex - b.warning.rowIndex);

  return (
    <div className="max-h-[70vh] overflow-auto border-t border-zinc-100">
      <p className="px-6 py-3 text-xs text-zinc-500">
        Dismissed warnings are left out of every count and report. They are remembered in this browser by Tracking ID,
        so they stay dismissed in other monthly files too, until the value they are about changes.
      </p>
      <table className="w-full border-separate border-spacing-0 text-left text-sm">
        <thead className="sticky top-0 bg-zinc-50 text-xs text-zinc-500">
          <tr>
            <th className="border-b border-zinc-200 px-3 py-2.5 font-semibold">Row</th>
            <th className="border-b border-zinc-200 px-3 py-2.5 font-semibold">{COLUMNS.trackingId}</th>
            <th className="border-b border-zinc-200 px-3 py-2.5 font-semibold">Warning</th>
            <th className="border-b border-zinc-200 px-3 py-2.5 font-semibold">Reason</th>
            <th className="border-b border-zinc-200 px-3 py-2.5" />
          </tr>
        </thead>
        <tbody>
          {sorted.map(({ warning, dismissal }, i) => (
            <tr key={`${warning.rowIndex}-${warning.type}-${i}`} className="align-top">
              <td className="border-b border-zinc-100 px-3 py-2.5 tabular-nums text-zinc-500">{warning.rowIndex + 1}</td>
              <td className="whitespace-nowrap border-b border-zinc-100 px-3 py-2.5 text-zinc-700">
                {rows[warning.rowIndex]?.[COLUMNS.trackingId] || <span className="italic text-zinc-400">empty</span>}
              </td>
              <td className="max-w-md border-b border-zinc-100 px-3 py-2.5">
                <LevelTag warning={warning} />
                <p className="mt-1 text-xs text-zinc-600">{warning.message}</p>
              </td>
              <td className="max-w-xs border-b border-zinc-100 px-3 py-2.5 text-xs text-zinc-700">
                {dismissal.reason}
                <p className="mt-0.5 text-zinc-400">
                  {new Date(dismissal.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                </p>
              </td>
              <td className="border-b border-zinc-100 px-3 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => restoreWarning(warning)}
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  <RotateCcw className="size-3" /> Restore
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
