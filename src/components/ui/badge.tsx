import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export const BADGE_TONES = {
  neutral: "bg-zinc-100 text-zinc-700 ring-zinc-200",
  error: "bg-[#fdeeec] text-[#a3261d] ring-[#f3c4bf]",
  warning: "bg-[#fff5df] text-[#8a5a00] ring-[#f3d99b]",
  info: "bg-[#edf4fd] text-[#1f5aa6] ring-[#c5d9f4]",
  good: "bg-brand-50 text-brand-700 ring-brand-200",
  ai: "bg-ink text-white ring-ink",
} as const;

export type BadgeTone = keyof typeof BADGE_TONES;

export function Badge({
  tone = "neutral",
  children,
  className,
  title,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset [&_svg]:size-3",
        BADGE_TONES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/** Primary / secondary buttons in the app theme. */
export const buttonClass = {
  primary:
    "inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4",
  secondary:
    "inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4",
  link: "text-sm font-medium text-brand-700 hover:underline",
};
