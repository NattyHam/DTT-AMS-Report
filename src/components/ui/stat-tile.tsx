import type { ReactNode } from "react";

import { CARD } from "@/components/ui/section";
import { STATUS_COLORS } from "@/config/chart-theme";
import { cn } from "@/lib/utils";

const TONES = {
  neutral: { text: "text-ink", accent: "#52525b" },
  good: { text: "text-[#11855e]", accent: STATUS_COLORS.good },
  warning: { text: "text-[#b87503]", accent: STATUS_COLORS.warning },
  bad: { text: "text-[#c22f25]", accent: STATUS_COLORS.critical },
} as const;

export interface TileDelta {
  /** e.g. "+12" or "-3.4 pts" */
  text: string;
  direction: "up" | "down" | "flat";
  /** Whether this change is good news; null = neutral. */
  good: boolean | null;
  /** e.g. "vs Sep 2026" */
  label: string;
}

interface StatTileProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: keyof typeof TONES;
  /** Optional 0-100 bar under the value (e.g. a percentage). */
  meter?: number;
  /** Change against the previous period. */
  delta?: TileDelta;
  className?: string;
}

export function StatTile({ label, value, hint, icon, tone = "neutral", meter, delta, className }: StatTileProps) {
  const t = TONES[tone];
  return (
    <div className={cn("relative min-w-0 overflow-hidden px-4 pb-3 pt-3.5", CARD, className)}>
      <span className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: t.accent }} />
      <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-600">
        {icon && <span className="text-zinc-400 [&_svg]:size-3.5">{icon}</span>}
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-1 flex items-baseline gap-2">
        <p className={cn("text-2xl font-semibold tabular-nums tracking-tight", t.text)}>{value}</p>
        {delta && (
          <span
            title={delta.label}
            className={cn(
              "rounded px-1 text-[11px] font-semibold tabular-nums",
              delta.good === null || delta.direction === "flat"
                ? "bg-zinc-100 text-zinc-600"
                : delta.good
                  ? "bg-[#e3f5ee] text-[#11855e]"
                  : "bg-[#fbe7e5] text-[#c22f25]"
            )}
          >
            {delta.direction === "up" ? "▲" : delta.direction === "down" ? "▼" : "■"} {delta.text}
          </span>
        )}
      </div>
      {delta && <p className="text-[10px] text-zinc-400">{delta.label}</p>}
      {meter !== undefined && (
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-zinc-100">
          <div
            className="h-full rounded-full"
            style={{ width: `${Math.max(0, Math.min(100, meter))}%`, backgroundColor: t.accent }}
          />
        </div>
      )}
      {hint && (
        <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-zinc-500" title={typeof hint === "string" ? hint : undefined}>
          {hint}
        </p>
      )}
    </div>
  );
}
