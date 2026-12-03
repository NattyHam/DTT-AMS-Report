/**
 * Thai public holidays excluded from business hours / business days (SLA support hours).
 * Add a new year here when its calendar is announced. Dates are "YYYY-MM-DD" (Gregorian).
 */
export const THAI_HOLIDAYS: Record<number, { date: string; name: string }[]> = {
  // พ.ศ. 2569 — Labour Day is a holiday; Royal Ploughing Day, Khao Phansa and Constitution Day are working days for this support contract.
  2026: [
    { date: "2026-01-01", name: "วันขึ้นปีใหม่" },
    { date: "2026-01-02", name: "วันหยุดราชการกรณีพิเศษ" },
    { date: "2026-03-03", name: "วันมาฆบูชา" },
    { date: "2026-04-06", name: "วันจักรี" },
    { date: "2026-04-13", name: "วันสงกรานต์" },
    { date: "2026-04-14", name: "วันสงกรานต์" },
    { date: "2026-04-15", name: "วันสงกรานต์" },
    { date: "2026-05-01", name: "วันแรงงาน" },
    { date: "2026-05-04", name: "วันฉัตรมงคล" },
    { date: "2026-05-31", name: "วันวิสาขบูชา" },
    { date: "2026-06-01", name: "หยุดชดเชยวันวิสาขบูชา" },
    { date: "2026-06-03", name: "วันเฉลิมพระชนมพรรษา สมเด็จพระนางเจ้าฯ พระบรมราชินี" },
    { date: "2026-07-28", name: "วันเฉลิมพระชนมพรรษา พระบาทสมเด็จพระเจ้าอยู่หัว" },
    { date: "2026-07-29", name: "วันอาสาฬหบูชา" },
    { date: "2026-08-12", name: "วันแม่แห่งชาติ" },
    { date: "2026-10-13", name: "วันคล้ายวันสวรรคต รัชกาลที่ 9" },
    { date: "2026-10-23", name: "วันปิยมหาราช" },
    { date: "2026-12-05", name: "วันพ่อแห่งชาติ" },
    { date: "2026-12-07", name: "วันหยุดชดเชย วันพ่อแห่งชาติ" },
    { date: "2026-12-31", name: "วันสิ้นปี" },
  ],
  // พ.ศ. 2570
  2027: [
    { date: "2027-01-01", name: "วันขึ้นปีใหม่" },
    { date: "2027-02-22", name: "วันหยุดตามประกาศ" },
    { date: "2027-04-06", name: "วันจักรี" },
    { date: "2027-04-13", name: "วันสงกรานต์" },
    { date: "2027-04-14", name: "วันสงกรานต์" },
    { date: "2027-04-15", name: "วันสงกรานต์" },
    { date: "2027-05-03", name: "วันหยุดตามประกาศ" },
    { date: "2027-05-04", name: "วันฉัตรมงคล" },
    { date: "2027-05-20", name: "วันหยุดตามประกาศ" },
    { date: "2027-06-03", name: "วันเฉลิมพระชนมพรรษา สมเด็จพระนางเจ้าฯ พระบรมราชินี" },
    { date: "2027-07-19", name: "วันหยุดตามประกาศ" },
    { date: "2027-07-28", name: "วันเฉลิมพระชนมพรรษา พระบาทสมเด็จพระเจ้าอยู่หัว" },
    { date: "2027-08-12", name: "วันแม่แห่งชาติ" },
    { date: "2027-10-13", name: "วันคล้ายวันสวรรคต รัชกาลที่ 9" },
    { date: "2027-10-25", name: "วันหยุดตามประกาศ" },
    { date: "2027-12-06", name: "วันหยุดตามประกาศ" },
    { date: "2027-12-31", name: "วันสิ้นปี" },
  ],
};

const HOLIDAY_SET = new Set(Object.values(THAI_HOLIDAYS).flat().map((h) => h.date));

/** Years that have a holiday calendar; business time outside them counts weekdays only. */
export const HOLIDAY_YEARS = Object.keys(THAI_HOLIDAYS).map(Number);

export function isThaiHoliday(dateKey: string): boolean {
  return HOLIDAY_SET.has(dateKey);
}

export const hasHolidayCalendar = (year: number) => year in THAI_HOLIDAYS;

/** Years among the given ones that have no holiday calendar, sorted. */
export function yearsWithoutHolidayCalendar(years: Iterable<number>): number[] {
  return [...new Set(years)].filter((y) => !hasHolidayCalendar(y)).sort((a, b) => a - b);
}
