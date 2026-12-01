import { isThaiHoliday } from "./holidays";

/**
 * Date helpers for the report format "D/M/YYYY", "D/M/YYYY H:MM" and "D/M/YYYY H:MM AM".
 * ISO "YYYY-MM-DD" is accepted as well.
 */

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const DMY =
  /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i;
const ISO = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;

export function parseDateTime(value: unknown): Date | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text) return null;

  let year: number, month: number, day: number;
  let hour = 0, minute = 0, second = 0;
  let period: string | undefined;

  const dmy = text.match(DMY);
  const iso = dmy ? null : text.match(ISO);

  if (dmy) {
    [day, month, year] = [Number(dmy[1]), Number(dmy[2]), Number(dmy[3])];
    hour = Number(dmy[4] ?? 0);
    minute = Number(dmy[5] ?? 0);
    second = Number(dmy[6] ?? 0);
    period = dmy[7]?.toUpperCase();
  } else if (iso) {
    [year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
    hour = Number(iso[4] ?? 0);
    minute = Number(iso[5] ?? 0);
    second = Number(iso[6] ?? 0);
  } else {
    return null;
  }

  if (period) {
    if (hour < 1 || hour > 12) return null;
    if (period === "AM" && hour === 12) hour = 0;
    else if (period === "PM" && hour !== 12) hour += 12;
  }

  if (
    month < 1 || month > 12 ||
    day < 1 || day > new Date(year, month, 0).getDate() ||
    hour > 23 || minute > 59 || second > 59
  ) {
    return null;
  }

  return new Date(year, month - 1, day, hour, minute, second);
}

/** "YYYY-MM-DD" key in local time. */
export function toDateKey(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function formatDate(date: Date | null): string {
  if (!date) return "-";
  return `${String(date.getDate()).padStart(2, "0")}/${String(
    date.getMonth() + 1
  ).padStart(2, "0")}/${date.getFullYear()}`;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;

/** Weekends and Thai public holidays (see holidays.ts) are outside support hours. */
export const isNonWorkingDay = (d: Date) => isWeekend(d) || isThaiHoliday(toDateKey(d));

const BUSINESS_START = 9;
const BUSINESS_END = 18;

/**
 * Business hours between two moments (09:00-18:00, Mon-Fri, excluding Thai public holidays).
 */
export function businessHoursBetween(start: Date, end: Date): number {
  if (end <= start) return 0;

  let total = 0;
  const day = startOfDay(start);

  while (day <= end) {
    if (!isNonWorkingDay(day)) {
      const open = new Date(day);
      open.setHours(BUSINESS_START, 0, 0, 0);
      const close = new Date(day);
      close.setHours(BUSINESS_END, 0, 0, 0);

      const from = Math.max(open.getTime(), start.getTime());
      const to = Math.min(close.getTime(), end.getTime());
      if (to > from) total += (to - from) / 3_600_000;
    }
    day.setDate(day.getDate() + 1);
  }

  return total;
}

/** Working days after the start date up to and including the end date (same day = 0). */
export function businessDaysBetween(start: Date, end: Date): number {
  const from = startOfDay(start);
  const to = startOfDay(end);
  if (to <= from) return 0;

  let count = 0;
  const day = new Date(from);
  day.setDate(day.getDate() + 1);

  while (day <= to) {
    if (!isNonWorkingDay(day)) count += 1;
    day.setDate(day.getDate() + 1);
  }

  return count;
}
