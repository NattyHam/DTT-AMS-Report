/**
 * The same defect in two monthly files (July + the August file that continues it).
 * Answer key: mock-data/expected-august-2026-carry-forward.md
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import type { CSVRow } from "@/types/dataset";
import { analyze } from "@/modules/dashboard/stats-scope";
import { filterByPeriod } from "@/modules/dashboard/period/period-analysis";
import { analyzeCarryOver, statRowIndexes } from "@/modules/data-quality/carry-over";
import { detectIssues } from "@/modules/data-quality/detect-issues";
import { analyzeRecurrence } from "@/modules/insights/recurrence";
import { profileDataset } from "@/modules/profiling/profile-dataset";

import { loadCSV, ruleWarningsByRow } from "./helpers";

const TODAY = new Date(2026, 11, 2);
const JULY = "defects-july-2026-with-issues.csv";
const AUG = "defects-august-2026-carry-forward.csv";

const july = loadCSV(JULY);
const august = loadCSV(AUG);
const rows = [...july, ...august];
const sources = [...july.map(() => JULY), ...august.map(() => AUG)];
const aug = (n: number) => july.length + n; // 1-based row number of the n-th August row

function warningsWithSources(list: CSVRow[], src?: string[]) {
  const issues = detectIssues(list, profileDataset(list, "x"), [], { today: TODAY, sources: src });
  return (row: number) => (issues.get(row - 1)?.warnings ?? []).map((w) => `${w.type}:${w.columns[0] ?? "row"}`).sort();
}

test("each file gets its report month, and older copies are superseded", () => {
  const carry = analyzeCarryOver(rows, sources);
  assert.equal(carry.reportMonth.get(JULY), "2026-07");
  assert.equal(carry.reportMonth.get(AUG), "2026-08");
  // July rows 1, 6, 9, 13, 16 continue in August rows 5, 1, 2, 3, 4.
  assert.deepEqual([...carry.superseded].map((i) => i + 1).sort((a, b) => a - b), [1, 6, 9, 13, 16]);
  assert.deepEqual(carry.chains.get(5)?.map((i) => i + 1), [6, aug(1)]);
});

test("carried rows are not duplicates; real duplicates still are", () => {
  const got = warningsWithSources(rows, sources);
  const alone = ruleWarningsByRow(july, TODAY);

  const extra = (row: number) => got(row).filter((w) => !alone[row]?.includes(w));
  assert.deepEqual(extra(1), ["carried_over:Tracking ID", "carry_over_status:Status"]); // closed in July, open again in August
  assert.deepEqual(extra(3), ["duplicate_id:Tracking ID"]); // ID reused for a new defect in August
  for (const r of [6, 9, 13, 16]) assert.deepEqual(extra(r), ["carried_over:Tracking ID"], `July row ${r}`);

  assert.deepEqual(got(aug(1)), ["carried_over:Tracking ID", "missing_expected:Resolution Date"]);
  assert.deepEqual(got(aug(2)), ["carried_over:Tracking ID"]);
  assert.deepEqual(got(aug(3)), ["carried_over:Tracking ID"]);
  // Unchanged copy of July row 16: not a Duplicate Row.
  assert.deepEqual(got(aug(4)), ["carried_over:Tracking ID", "missing_expected:Resolution Date"]);
  assert.deepEqual(got(aug(5)), ["carried_over:Tracking ID", "missing_expected:Resolution Date"]);
  assert.deepEqual(got(aug(6)), []);
  assert.deepEqual(got(aug(7)), ["duplicate_id:Tracking ID"]); // twice in the August file
  assert.deepEqual(got(aug(8)), ["duplicate_id:Tracking ID"]);
  assert.deepEqual(got(aug(9)), ["duplicate_id:Tracking ID"]);
  assert.deepEqual(got(aug(10)), []);
  assert.deepEqual(got(aug(11)), []);

  // No July warning disappears.
  for (const [row, list] of Object.entries(alone)) {
    for (const w of list) assert.ok(got(Number(row)).includes(w), `July row ${row} lost ${w}`);
  }
});

test("without file names the same rows are duplicates, as before", () => {
  const got = warningsWithSources(rows);
  assert.ok(got(6).includes("duplicate_id:Tracking ID"));
  assert.ok(got(16).includes("duplicate_row:row"));
  assert.ok(!got(6).includes("carried_over:Tracking ID"));
});

test("statistics count a carried defect once, with its latest status", () => {
  const carry = analyzeCarryOver(rows, sources);
  const statRows = rows.filter((_, i) => !carry.superseded.has(i));
  assert.equal(statRows.length, rows.length - 5);
  const latest = statRows.filter((r) => r["Tracking ID"] === "Issue - 675009");
  assert.equal(latest.length, 1);
  assert.equal(latest[0]["Status"], "07_Issue_Closed");

  // The carried copy must not look like the defect recurring.
  const ids = (list: CSVRow[]) =>
    analyzeRecurrence(list).groups.flatMap((g) => g.rowIndexes.map((i) => list[i]["Tracking ID"] ?? ""));
  const dupInGroup = (list: CSVRow[]) => {
    const all = ids(list);
    return all.filter((id, i) => all.indexOf(id) !== i);
  };
  const carriedIds = ["Issue - 675001", "Issue - 675006", "Issue - 675009", "Issue - 675013", "Issue - 675016"];
  // With every row, carried copies form fake recurrence groups ...
  assert.ok(dupInGroup(rows).some((id) => carriedIds.includes(id)));
  // ... with one row per defect they do not.
  assert.deepEqual(dupInGroup(statRows).filter((id) => carriedIds.includes(id)), []);
});

test("a quiet month with more carried rows than new ones still gets the right report month", () => {
  const carried = july.slice(0, 6).map((r) => ({ ...r }));
  const fresh = august.slice(5, 8);
  const file = [...carried, ...fresh];
  const carry = analyzeCarryOver([...july, ...file], [...july.map(() => "jul"), ...file.map(() => "aug")]);
  assert.equal(carry.reportMonth.get("aug"), "2026-08");
});

test('"as reported": July shows exactly the numbers of the July file on its own', () => {
  const carry = analyzeCarryOver(rows, sources);
  const reported = statRowIndexes(rows, carry, "reported").map((i) => rows[i]);
  const julyPeriod = { kind: "month" as const, month: "2026-07" };

  assert.deepEqual(analyze(filterByPeriod(reported, julyPeriod)), analyze(filterByPeriod(july, julyPeriod)));
  // August is the newest report, so its own month is the same in both views.
  const latest = statRowIndexes(rows, carry, "latest").map((i) => rows[i]);
  const augPeriod = { kind: "month" as const, month: "2026-08" };
  assert.deepEqual(analyze(filterByPeriod(reported, augPeriod)), analyze(filterByPeriod(latest, augPeriod)));
  // ...while "latest" moves July's numbers (otherwise this test would prove nothing).
  assert.notDeepEqual(analyze(filterByPeriod(latest, julyPeriod)), analyze(filterByPeriod(july, julyPeriod)));
});

test('"latest": July defects show how they ended up in August', () => {
  const carry = analyzeCarryOver(rows, sources);
  const latest = statRowIndexes(rows, carry, "latest").map((i) => rows[i]);
  const reported = statRowIndexes(rows, carry, "reported").map((i) => rows[i]);
  const status = (list: CSVRow[], id: string) => list.filter((r) => r["Tracking ID"] === id).map((r) => r["Status"]);

  assert.deepEqual(status(latest, "Issue - 675009"), ["07_Issue_Closed"]);
  assert.deepEqual(status(reported, "Issue - 675009"), ["02_Issue_Assigned - Pending Resolution"]);
  assert.equal(latest.length, reported.length); // every defect once in both views
});
