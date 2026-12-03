"use client";

import { useState, type ReactNode } from "react";
import { EyeOff, Sparkles } from "lucide-react";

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

export function WarningItem({ warning, actions }: { warning: RowWarning; actions?: ReactNode }) {
  return (
    <div className="space-y-1">
      <LevelTag warning={warning} />
      <p className="text-xs leading-snug text-zinc-700">{warning.message}</p>
      {warning.suggestion && (
        <p className="text-xs text-zinc-500">
          Suggested: <span className="font-semibold text-ink">{warning.suggestion}</span>
        </p>
      )}
      {actions}
    </div>
  );
}

const PRESET_REASONS = ["Checked: the value is correct", "AI is wrong here", "Known exception, agreed with the owner"];

/**
 * "Dismiss" link that asks why, then hides the warning everywhere (it can be restored from the
 * Dismissed tab). The reason is required, so a dismissal is never silent.
 */
export function DismissControl({ onDismiss }: { onDismiss: (reason: string) => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");

  if (!open) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-ink hover:underline"
        title="Hide this warning; you will be asked why"
      >
        <EyeOff className="size-3" /> Dismiss
      </button>
    );
  }

  const confirm = () => {
    if (!reason.trim()) return;
    onDismiss(reason);
    setOpen(false);
    setReason("");
  };

  return (
    <div className="space-y-1.5 rounded-md border border-zinc-200 bg-zinc-50 p-2" onClick={(e) => e.stopPropagation()}>
      <p className="text-[11px] font-semibold text-zinc-700">Why is this not a problem?</p>
      <div className="flex flex-wrap gap-1">
        {PRESET_REASONS.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setReason(r)}
            className={`rounded border px-1.5 py-0.5 text-[11px] ${reason === r ? "border-brand-400 bg-brand-50 text-brand-800" : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100"}`}
          >
            {r}
          </button>
        ))}
      </div>
      <input
        autoFocus
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") confirm();
          if (e.key === "Escape") {
            e.stopPropagation(); // close this box, not the window around it
            setOpen(false);
          }
        }}
        placeholder="Or write your own reason"
        className="w-full rounded border border-zinc-300 bg-white px-2 py-1 text-xs outline-none focus:border-brand-500"
      />
      <div className="flex justify-end gap-1.5">
        <button type="button" onClick={() => setOpen(false)} className="rounded px-2 py-0.5 text-[11px] text-zinc-600 hover:bg-zinc-200">
          Cancel
        </button>
        <button
          type="button"
          onClick={confirm}
          disabled={!reason.trim()}
          className="rounded bg-ink px-2 py-0.5 text-[11px] font-semibold text-white disabled:opacity-40"
        >
          Dismiss warning
        </button>
      </div>
    </div>
  );
}
