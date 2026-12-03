/** Date reading and business-time arithmetic, especially across month and year boundaries. */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  businessDaysBetween,
  businessHoursBetween,
  describeDateProblem,
  fromExcelSerial,
  parseDateTime,
  parseMonthValue,
  suggestDateFix,
} from "@/modules/domain/date-time";
import { yearsWithoutHolidayCalendar } from "@/modules/domain/holidays";

const d = (text: string) => {
  const date = parseDateTime(text);
  assert.ok(date, `could not read ${text}`);
  return date;
};

test("reads the report formats and rejects impossible dates", () => {
  assert.deepEqual(d("16/7/2026 13:05"), new Date(2026, 6, 16, 13, 5));
  assert.deepEqual(d("16/7/2026 1:05 PM"), new Date(2026, 6, 16, 13, 5));
  assert.deepEqual(d("16/7/2026 12:00 AM"), new Date(2026, 6, 16, 0, 0));
  assert.deepEqual(d("2027-01-12 09:30"), new Date(2027, 0, 12, 9, 30));
  assert.deepEqual(d("29/2/2028"), new Date(2028, 1, 29)); // leap year

  for (const bad of ["29/2/2027", "31/6/2026", "16/7/2026 25:00", "16/7/2026 10:60", "13/13/2026", "2026/07/15", "46220.04167", "July"]) {
    assert.equal(parseDateTime(bad), null, bad);
  }
});

test("explains why a date cannot be read", () => {
  assert.match(describeDateProblem("31/6/2026 10:00"), /June 2026 has 30 days/);
  assert.match(describeDateProblem("29/2/2027"), /February 2027 has 28 days/);
  assert.match(describeDateProblem("16/7/2026 25:00"), /hour 25/);
  assert.match(describeDateProblem("16/7/2026 13:00 PM"), /hour 13 cannot be used with PM/);
  assert.match(describeDateProblem("2026/07/15"), /year-first/);
  assert.match(describeDateProblem("46392"), /Excel date number \(= 5\/1\/2027\)/);
  assert.match(describeDateProblem("next week"), /not in D\/M\/YYYY/);
});

test("Excel date numbers and year-first dates get a suggested rewrite", () => {
  assert.deepEqual(fromExcelSerial("46392"), new Date(2027, 0, 5));
  assert.deepEqual(fromExcelSerial("46220.04167"), new Date(2026, 6, 17, 1, 0));
  assert.equal(fromExcelSerial("42"), null);
  assert.equal(suggestDateFix("46220.04167", true), "17/7/2026 1:00");
  assert.equal(suggestDateFix("46392", false), "5/1/2027");
  assert.equal(suggestDateFix("2026/07/15", false), "15/7/2026");
  assert.equal(suggestDateFix("31/6/2026", false), null); // the intended day is unknown
});

test("business days skip weekends and Thai holidays across the year end", () => {
  // Wed 30/12/2026 -> Wed 6/1/2027: 31/12 and 1/1 are holidays, 2-3/1 a weekend.
  assert.equal(businessDaysBetween(d("30/12/2026 10:00"), d("6/1/2027")), 3);
  // Across a month end with a weekend: Fri 31/7/2026 -> Tue 4/8/2026.
  assert.equal(businessDaysBetween(d("31/7/2026"), d("4/8/2026")), 2);
  // 28-29/7/2026 are holidays.
  assert.equal(businessDaysBetween(d("27/7/2026"), d("30/7/2026")), 1);
  assert.equal(businessDaysBetween(d("6/1/2027"), d("30/12/2026")), 0);
});

test("business hours across the year end", () => {
  // Wed 30/12/2026 17:00 -> Mon 4/1/2027 16:00: 1 h + 7 h.
  assert.equal(businessHoursBetween(d("30/12/2026 17:00"), d("4/1/2027 16:00")), 8);
  // Created on a holiday night, answered on the next working morning.
  assert.equal(businessHoursBetween(d("31/12/2026 23:30"), d("4/1/2027 10:00")), 1);
});

test("Month column values, with or without a year", () => {
  assert.deepEqual(parseMonthValue("July"), { month: 7, year: null });
  assert.deepEqual(parseMonthValue(" jul "), { month: 7, year: null });
  assert.deepEqual(parseMonthValue("Sept"), { month: 9, year: null });
  assert.deepEqual(parseMonthValue("December 2026"), { month: 12, year: 2026 });
  assert.deepEqual(parseMonthValue("Jan-27"), { month: 1, year: 2027 });
  assert.deepEqual(parseMonthValue("7/2026"), { month: 7, year: 2026 });
  assert.deepEqual(parseMonthValue("2027-01"), { month: 1, year: 2027 });
  for (const bad of ["Janury", "13/2026", "Ju", "", "2026"]) assert.equal(parseMonthValue(bad), null, bad);
});

test("years without a holiday calendar are reported", () => {
  assert.deepEqual(yearsWithoutHolidayCalendar([2026, 2025, 2027, 2028, 2025]), [2025, 2028]);
});
