import { Sparkles } from "lucide-react";

import { LEVEL_COLORS } from "@/components/ui/levels";
import { WARNING_CATALOG, type RowWarning } from "@/modules/data-quality/warnings";

/** Level tag: coloured dot + label, with an "AI" chip when the AI review found it. */
export function LevelTag({ warning }: { warning: RowWarning }) {
  const c = LEVEL_COLORS[warning.level];
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset"
        style={{ backgroundColor: c.tint, color: c.text, ["--tw-ring-color" as string]: c.ring }}
      >
        <span className="size-1.5 rounded-full" style={{ backgroundColor: c.solid }} />
        {WARNING_CATALOG[warning.type].label}
      </span>
      {warning.byAI && (
        <span className="inline-flex items-center gap-0.5 rounded bg-ink px-1.5 py-0.5 text-[10px] font-semibold text-white" title="Found by the AI content review">
          <Sparkles className="size-2.5" /> AI
        </span>
      )}
      {warning.uncertain && <span className="text-[10px] font-medium text-zinc-500">needs review</span>}
    </span>
  );
}

export function WarningItem({ warning }: { warning: RowWarning }) {
  return (
    <div className="space-y-1">
      <LevelTag warning={warning} />
      <p className="text-xs leading-snug text-zinc-700">{warning.message}</p>
      {warning.suggestion && (
        <p className="text-xs text-zinc-500">
          Suggested: <span className="font-semibold text-ink">{warning.suggestion}</span>
        </p>
      )}
    </div>
  );
}
