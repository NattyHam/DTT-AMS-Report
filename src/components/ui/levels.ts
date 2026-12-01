import type { WarningLevel } from "@/modules/data-quality/warnings";

/**
 * One colour set per warning level, shared by tags, highlighted cells and legends.
 * Solid colours match the chart status palette; tints are light enough for text on top.
 */
export const LEVEL_COLORS: Record<
  WarningLevel,
  { solid: string; tint: string; text: string; ring: string; label: string }
> = {
  error: { solid: "#d63a2f", tint: "#fdeeec", text: "#a3261d", ring: "#f3c4bf", label: "Error" },
  warning: { solid: "#f2a516", tint: "#fff5df", text: "#8a5a00", ring: "#f3d99b", label: "Warning" },
  info: { solid: "#3a7fd6", tint: "#edf4fd", text: "#1f5aa6", ring: "#c5d9f4", label: "Info" },
};

/** Inline style for a highlighted table cell: tinted background + solid bar on the left. */
export function cellHighlight(level: WarningLevel): React.CSSProperties {
  const c = LEVEL_COLORS[level];
  return { backgroundColor: c.tint, boxShadow: `inset 3px 0 0 ${c.solid}` };
}
