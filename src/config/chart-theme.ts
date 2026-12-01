/**
 * Chart colours by the job they do (validated with the dataviz palette checks).
 *
 * - status: green / amber / red for good / attention / bad. Saturated but not neon;
 *   passes colour-blind separation as a set. Always shown with a legend or label.
 * - severity: ordinal red ramp, Sev 1 darkest.
 * - primary: blue for plain counts and trends, so it never reads as a status.
 * - sequential: blue ramp for heatmaps (darker = more).
 */

export const STATUS_COLORS = {
  good: "#18a878",
  warning: "#f2a516",
  critical: "#d63a2f",
} as const;

export const SEVERITY_COLORS: Record<string, string> = {
  "Sev 1": "#8a2015",
  "Sev 2": "#b5321f",
  "Sev 3 - High": "#d94b2b",
  "Sev 3 - Medium": "#e86f45",
  "Sev 4": "#f0956a",
};

export const SEQUENTIAL = ["#eef4fc", "#cfe0f7", "#a9cbf3", "#6fa6e8", "#3a7fd6", "#2462b3", "#173f78"];

export const CHART_COLORS = {
  within: STATUS_COLORS.good,
  beyond: STATUS_COLORS.critical,
  closed: STATUS_COLORS.good,
  carryForward: STATUS_COLORS.warning,
  warning: STATUS_COLORS.warning,

  /** Plain counts and trend lines. */
  primary: "#3a7fd6",
  /** Selected / emphasised mark inside a blue series. */
  highlight: "#173f78",

  // Chrome
  text: "#111412",
  muted: "#71717a",
  grid: "#ececec",
  axis: "#d4d4d8",
  background: "#ffffff",
};

/** Shared Recharts axis styling so every chart reads the same. */
export const AXIS_TICK = { fill: CHART_COLORS.muted, fontSize: 11 };
