
import type { CSVRow } from "@/types/dataset";

export interface IssueTrendData {
  date: string;
  total: number;
}

export interface PeakDayData {
  date: string;
  total: number;
}

export interface IssueTrendAnalysisResult {
  dailyIssues: IssueTrendData[];
  totalIssues: number;
  peakDay: PeakDayData | null;
  dailyAverage: number;
}

export function parseCreationDate(value: unknown): string | null {
  if (value === null || value === undefined) return null;

  const rawDate = String(value).trim();
  if (!rawDate) return null;

  const match = rawDate.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i
  );

  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);

  let hour = match[4] !== undefined ? Number(match[4]) : 0;
  const minute = match[5] !== undefined ? Number(match[5]) : 0;
  const second = match[6] !== undefined ? Number(match[6]) : 0;

  const period = match[7]?.toUpperCase();

  if (period) {
    if (hour < 1 || hour > 12) return null;

    if (period === "AM" && hour === 12) {
      hour = 0;
    } else if (period === "PM" && hour !== 12) {
      hour += 12;
    }
  } else if (hour < 0 || hour > 23) {
    return null;
  }

  const daysInMonth = new Date(year, month, 0).getDate();

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysInMonth ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }

  return [
    String(year).padStart(4, "0"),
    String(month).padStart(2, "0"),
    String(day).padStart(2, "0"),
  ].join("-");
}

export function analyzeIssueTrend(
  rows: CSVRow[]
): IssueTrendAnalysisResult {
  const dailyCounts = new Map<string, number>();

  rows.forEach((row) => {
    const dateKey = parseCreationDate(row["Creation Date/Time"]);

    if (!dateKey) return;

    dailyCounts.set(
      dateKey,
      (dailyCounts.get(dateKey) ?? 0) + 1
    );
  });

  const dailyIssues = Array.from(dailyCounts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, total]) => ({
      date,
      total,
    }));

  const totalIssues = dailyIssues.reduce(
    (sum, item) => sum + item.total,
    0
  );

  const peakDay =
    dailyIssues.length > 0
      ? dailyIssues.reduce((peak, current) =>
          current.total > peak.total ? current : peak
        )
      : null;

  const firstDate = dailyIssues[0]?.date;
  const lastDate = dailyIssues[dailyIssues.length - 1]?.date;

  let daysInRange = 0;

  if (firstDate && lastDate) {
    const start = new Date(`${firstDate}T00:00:00`);
    const end = new Date(`${lastDate}T00:00:00`);

    daysInRange =
      Math.round(
        (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)
      ) + 1;
  }

  const dailyAverage =
    daysInRange > 0 ? totalIssues / daysInRange : 0;

  return {
    dailyIssues,
    totalIssues,
    peakDay,
    dailyAverage,
  };
}
