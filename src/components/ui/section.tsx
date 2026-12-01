import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Shared card surface: white, clear border and a soft shadow so cards stand off the page. */
export const CARD = "rounded-xl border border-zinc-300/80 bg-white shadow-[0_1px_3px_rgba(16,24,20,0.08)]";

interface SectionProps {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  footnote?: ReactNode;
}

/** The one card style used by every page section. */
export function Section({
  title,
  description,
  actions,
  icon,
  children,
  className,
  bodyClassName,
  footnote,
}: SectionProps) {
  return (
    <section className={cn("min-w-0 overflow-hidden", CARD, className)}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50 px-5 py-3">
        <div className="flex min-w-0 items-center gap-3">
          {icon ? (
            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-700 [&_svg]:size-4">
              {icon}
            </span>
          ) : (
            <span className="h-5 w-1 shrink-0 rounded-full bg-brand-500" />
          )}
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-zinc-500">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>

      <div className={cn("space-y-5 p-5", bodyClassName)}>{children}</div>

      {footnote && (
        <footer className="border-t border-zinc-200 bg-zinc-50 px-5 py-2.5 text-xs text-zinc-500">{footnote}</footer>
      )}
    </section>
  );
}

/** Compact card for one chart inside a dashboard grid. */
export function ChartCard({
  title,
  subtitle,
  actions,
  children,
  className,
  footnote,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  footnote?: ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col overflow-hidden", CARD, className)}>
      <div className="flex items-start justify-between gap-3 border-b border-zinc-200 bg-zinc-50 px-4 py-2.5">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="mt-0.5 h-4 w-1 shrink-0 rounded-full bg-brand-500" />
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-ink">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-zinc-500">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      <div className="flex-1 p-4">{children}</div>
      {footnote && <p className="border-t border-zinc-200 bg-zinc-50 px-4 py-2 text-[11px] text-zinc-500">{footnote}</p>}
    </div>
  );
}

/** Heading that groups the cards below it on a page ("Overview", "SLA & status"...). */
export function PageGroup({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 pt-2">
        <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-brand-800">{title}</h2>
        {description && <span className="text-xs text-zinc-500">{description}</span>}
        <span className="h-px flex-1 bg-zinc-300" />
      </div>
      {children}
    </div>
  );
}

/** Legend row: always shown next to multi-series charts so colour is never the only cue. */
export function Legend({ items }: { items: { label: string; color: string; value?: ReactNode }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-600">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ backgroundColor: item.color }} />
          {item.label}
          {item.value !== undefined && <span className="tabular-nums font-medium text-ink">{item.value}</span>}
        </span>
      ))}
    </div>
  );
}
