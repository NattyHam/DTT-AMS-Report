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

const EXCEL_EPOCH = Date.UTC(1899, 11, 30);

/** Excel stores dates as days since 30/12/1899; a CSV saved from Excel can contain that number. */
export function fromExcelSerial(value: string): Date | null {
  const text = value.trim();
  if (!/^\d{4,6}(\.\d+)?$/.test(text)) return null;
  const serial = Number(text);
  // 1/1/1990 .. 31/12/2100: anything else is just a number.
  if (serial < 32874 || serial > 73415) return null;
  const utc = new Date(EXCEL_EPOCH + Math.round(serial * 86_400) * 1000);
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate(), utc.getUTCHours(), utc.getUTCMinutes());
}

/** Says in plain words why a value is not a readable date, for the warning message. */
export function describeDateProblem(value: string): string {
  const text = value.trim();

  const serial = fromExcelSerial(text);
  if (serial) {
    const time = serial.getHours() || serial.getMinutes() ? ` ${serial.getHours()}:${String(serial.getMinutes()).padStart(2, "0")}` : "";
    return `looks like an Excel date number (= ${serial.getDate()}/${serial.getMonth() + 1}/${serial.getFullYear()}${time}); the cell was saved as a number`;
  }

  const dmy = text.match(DMY);
  const iso = dmy ? null : text.match(ISO);
  if (!dmy && !iso) {
    return /^\d{4}\/\d{1,2}\/\d{1,2}/.test(text)
      ? "year-first with slashes is not accepted; write D/M/YYYY"
      : "not in D/M/YYYY or D/M/YYYY H:MM format";
  }

  const [day, month, year] = dmy
    ? [Number(dmy[1]), Number(dmy[2]), Number(dmy[3])]
    : [Number(iso![3]), Number(iso![2]), Number(iso![1])];
  const [hour, minute] = dmy ? [Number(dmy[4] ?? 0), Number(dmy[5] ?? 0)] : [Number(iso![4] ?? 0), Number(iso![5] ?? 0)];
  const period = dmy?.[7];

  if (month < 1 || month > 12) return `month ${month} does not exist`;
  const days = new Date(year, month, 0).getDate();
  if (day < 1 || day > days) return `${MONTH_NAMES[month - 1]} ${year} has ${days} days`;
  if (period && (hour < 1 || hour > 12)) return `hour ${hour} cannot be used with ${period.toUpperCase()}`;
  if (hour > 23) return `hour ${hour} does not exist (00-23)`;
  if (minute > 59) return `minute ${minute} does not exist (00-59)`;
  return "not a valid date";
}

/** "D/M/YYYY" or "D/M/YYYY H:MM" (time only when it is not midnight), the report's own format. */
export function formatReportDate(date: Date, withTime: boolean): string {
  const day = `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
  return withTime ? `${day} ${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}` : day;
}

/** A readable rewrite of an unreadable date when the intent is certain (Excel number, year-first slashes). */
export function suggestDateFix(value: string, withTime: boolean): string | null {
  const text = value.trim();
  const serial = fromExcelSerial(text);
  if (serial) return formatReportDate(serial, withTime);

  const yearFirst = text.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})(\s+.*)?$/);
  if (yearFirst) {
    const candidate = `${Number(yearFirst[3])}/${Number(yearFirst[2])}/${yearFirst[1]}${yearFirst[4] ?? ""}`;
    return parseDateTime(candidate) ? candidate : null;
  }
  return null;
}

/** Month column value: "July", "Jul", "July 2026", "Jul-26", "7/2026", "2026-07". Year is null when not written. */
export function parseMonthValue(value: string | null | undefined): { month: number; year: number | null } | null {
  const text = (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!text) return null;

  const byName = text.match(/^([a-z]+)\.?(?:[\s\-/,']+(\d{2}|\d{4}))?$/);
  if (byName) {
    const name = byName[1];
    const index = MONTH_NAMES.findIndex((m) => m.toLowerCase() === name || (name.length >= 3 && m.toLowerCase().startsWith(name)));
    if (index < 0) return null;
    const y = byName[2];
    return { month: index + 1, year: y ? (y.length === 2 ? 2000 + Number(y) : Number(y)) : null };
  }

  const monthYear = text.match(/^(\d{1,2})\/(\d{4})$/);
  const yearMonth = text.match(/^(\d{4})-(\d{1,2})$/);
  const [m, y] = monthYear
    ? [Number(monthYear[1]), Number(monthYear[2])]
    : yearMonth
      ? [Number(yearMonth[2]), Number(yearMonth[1])]
      : [0, 0];
  return m >= 1 && m <= 12 ? { month: m, year: y } : null;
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
