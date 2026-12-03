/**
 * Runs every rule / profile check on the mock CSVs and compares each row with its answer key
 * (tests/fixtures/*.expected.json; the notes explain why each row is expected to warn or not).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { detectIssues } from "@/modules/data-quality/detect-issues";
import { yearsMissingHolidays } from "@/modules/data-quality/rule-checks";
import { profileDataset } from "@/modules/profiling/profile-dataset";

import { loadCSV, ruleWarningsByRow } from "./helpers";

interface Fixture {
  file: string;
  rows: Record<string, { id: string; expect: string[]; note: string }>;
}

const FIXTURES = ["july-2026.expected.json", "cross-year.expected.json"].map(
  (name) => JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8")) as Fixture
);

const TODAY = new Date(2026, 11, 2);

for (const fixture of FIXTURES) {
  test(`${fixture.file}: every row gets exactly the expected warnings`, () => {
    const rows = loadCSV(fixture.file);
    assert.equal(rows.length, Object.keys(fixture.rows).length, "row count changed: update the fixture");

    const actual = ruleWarningsByRow(rows, TODAY);
    const failures: string[] = [];
    for (const [row, { id, expect, note }] of Object.entries(fixture.rows)) {
      assert.equal(rows[Number(row) - 1]["Tracking ID"], id, `row ${row} moved`);
      const got = actual[Number(row)];
      if (got.join("|") !== [...expect].sort().join("|")) {
        failures.push(`row ${row} (${id}) - ${note}\n    expected: ${expect.join(", ") || "none"}\n    got:      ${got.join(", ") || "none"}`);
      }
    }
    assert.equal(failures.length, 0, "\n" + failures.join("\n"));
  });
}

const suggestionOf = (file: string, row: number, type: string) => {
  const rows = loadCSV(file);
  const issues = detectIssues(rows, profileDataset(rows, file), [], { today: TODAY });
  return issues.get(row - 1)?.warnings.find((w) => w.type === type)?.suggestion;
};

test("suggestions give the value that fixes the warning", () => {
  const july = "defects-july-2026-with-issues.csv";
  const cross = "defects-dec2026-jan2027-cross-year.csv";
  assert.equal(suggestionOf(july, 73, "sla_resolution"), "Within");
  assert.equal(suggestionOf(july, 36, "sla_resolution"), "Beyond");
  assert.equal(suggestionOf(july, 75, "invalid_format"), "17/7/2026 1:00");
  assert.equal(suggestionOf(july, 64, "invalid_format"), "15/7/2026");
  assert.equal(suggestionOf(cross, 7, "month_mismatch"), "December 2026");
  assert.equal(suggestionOf(cross, 9, "month_mismatch"), "December");
  assert.equal(suggestionOf(cross, 10, "invalid_value"), "January");
  assert.equal(suggestionOf(cross, 13, "date_range"), "7/1/2027");
  assert.equal(suggestionOf(cross, 20, "invalid_format"), "5/1/2027");
  assert.equal(suggestionOf(cross, 18, "sla_resolution"), "Within");
});

test("the creation date message says that date and SLA checks were skipped", () => {
  const rows = loadCSV("defects-july-2026-with-issues.csv");
  const issues = detectIssues(rows, profileDataset(rows, "x"), [], { today: TODAY });
  const message = issues.get(74)?.warnings.find((w) => w.type === "invalid_format")?.message ?? "";
  assert.match(message, /Excel date number/);
  assert.match(message, /SLA checks were skipped/);
});

test("SLA messages say when a year has no holiday calendar", () => {
  const rows = loadCSV("defects-dec2026-jan2027-cross-year.csv");
  const issues = detectIssues(rows, profileDataset(rows, "x"), [], { today: TODAY });
  assert.match(issues.get(15)?.warnings[0].message ?? "", /no holiday calendar for 2025/);
  assert.deepEqual(yearsMissingHolidays(rows, TODAY), [2025]);
});

test("several monthly files combined give each row the same warnings as its own file", () => {
  const files = [
    "defects-july-2026-with-issues.csv",
    "mock_august_2026.csv",
    "mock_september_2026.csv",
    "mock_october_2026.csv",
    "defects-dec2026-jan2027-cross-year.csv",
  ];
  const parts = files.map(loadCSV);
  const combined = ruleWarningsByRow(parts.flat(), TODAY);

  let offset = 0;
  parts.forEach((rows, i) => {
    const alone = ruleWarningsByRow(rows, TODAY);
    rows.forEach((_, r) => {
      assert.deepEqual(combined[offset + r + 1], alone[r + 1], `${files[i]} row ${r + 1}`);
    });
    offset += rows.length;
  });
});
