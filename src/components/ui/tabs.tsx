"use client";

import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export interface TabItem<T extends string> {
  value: T;
  label: ReactNode;
  count?: number;
  icon?: ReactNode;
}

interface TabsProps<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  variant?: "underline" | "pill";
  size?: "sm" | "md";
  className?: string;
}

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  variant = "underline",
  size = "md",
  className,
}: TabsProps<T>) {
  return (
    <div
      role="tablist"
      className={cn(
        variant === "underline"
          ? "flex gap-6 border-b border-zinc-200"
          : "inline-flex flex-wrap gap-0.5 rounded-lg bg-zinc-100 p-0.5",
        className
      )}
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              "inline-flex items-center gap-1.5 font-medium transition-colors [&_svg]:size-3.5",
              size === "sm" ? "text-xs" : "text-sm",
              variant === "underline"
                ? cn(
                    "-mb-px border-b-2 px-0.5 pb-2.5",
                    active ? "border-brand-600 text-ink" : "border-transparent text-zinc-500 hover:text-ink"
                  )
                : cn(
                    "rounded-md",
                    size === "sm" ? "px-2 py-1" : "px-3 py-1.5",
                    active ? "bg-white text-ink shadow-xs" : "text-zinc-500 hover:text-ink"
                  )
            )}
          >
            {item.icon}
            {item.label}
            {item.count !== undefined && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-px text-[11px] tabular-nums",
                  active ? "bg-brand-600 text-white" : "bg-zinc-200 text-zinc-600"
                )}
              >
                {item.count.toLocaleString()}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
