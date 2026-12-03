/** "Apply all suggestions": every suggested value must really fix its warning and break nothing else. */
import { test } from "node:test";
import assert from "node:assert/strict";

import type { CSVRow } from "@/types/dataset";
import { detectIssues } from "@/modules/data-quality/detect-issues";
import { planFixes, similarFixes } from "@/modules/data-quality/fixes";
import { makeWarning } from "@/modules/data-quality/warnings";
import { profileDataset } from "@/modules/profiling/profile-dataset";

import { loadCSV } from "./helpers";

const TODAY = new Date(2026, 11, 2);
const check = (rows: CSVRow[]) =>
  [...detectIssues(rows, profileDataset(rows, "x"), [], { today: TODAY }).values()].flatMap((r) => r.warnings);

for (const file of ["defects-july-2026-with-issues.csv", "defects-dec2026-jan2027-cross-year.csv"]) {
  test(`${file}: applying every suggestion clears those warnings without new errors`, () => {
    const rows = loadCSV(file);
    const before = check(rows);
    const plan = planFixes(before, rows);
    const fixes = plan.groups.flatMap((g) => g.fixes);
    assert.ok(fixes.length > 0);

    const fixed = rows.map((r) => ({ ...r }));
    fixes.forEach((f) => (fixed[f.rowIndex][f.column] = f.value));
    const after = check(fixed);

    const fixedCells = new Set(fixes.map((f) => `${f.rowIndex}|${f.warning.type}|${f.column}`));
    const left = after.filter((w) => fixedCells.has(`${w.rowIndex}|${w.type}|${w.columns[0]}`));
    assert.deepEqual(left.map((w) => `row ${w.rowIndex + 1} ${w.type}: ${w.message}`), []);

    const key = (w: { rowIndex: number; type: string; columns: string[] }) => `${w.rowIndex}|${w.type}|${w.columns.join(",")}`;
    const beforeKeys = new Set(before.map(key));
    const added = after.filter((w) => !beforeKeys.has(key(w)) && w.level !== "info");
    // July row 75: the Excel number really is 17/7/2026 1:00, which is after the row's own response time,
    // so the source value was wrong to begin with. The bulk-fix window lists such new problems before applying.
    const known = file.startsWith("defects-july") ? ["row 75 date_order", "row 75 date_order"] : [];
    assert.deepEqual(added.map((w) => `row ${w.rowIndex + 1} ${w.type}`), known);
  });
}

test("a cell with two different suggestions is left for the user", () => {
  const rows: CSVRow[] = [{ SLA: "Within" }];
  const plan = planFixes(
    [
      makeWarning("sla_resolution", 0, ["SLA"], "a", { suggestion: "Beyond" }),
      makeWarning("inconsistent_format", 0, ["SLA"], "b", { suggestion: "within" }),
    ],
    rows
  );
  assert.equal(plan.groups.length, 0);
  assert.deepEqual(plan.conflicts, [{ rowIndex: 0, column: "SLA", values: ["Beyond", "within"] }]);
});

test("similar fixes match the same check, column, current value and suggestion", () => {
  const rows: CSVRow[] = [{ Month: "Janury" }, { Month: "Janury" }, { Month: "Febuary" }, { Month: "Janury" }];
  const warnings = [
    makeWarning("invalid_value", 0, ["Month"], "", { suggestion: "January" }),
    makeWarning("invalid_value", 1, ["Month"], "", { suggestion: "January" }),
    makeWarning("invalid_value", 2, ["Month"], "", { suggestion: "February" }),
    makeWarning("invalid_value", 3, ["Month"], "", { suggestion: "February" }), // created in February
  ];
  assert.deepEqual(similarFixes(warnings[0], warnings, rows).map((f) => f.rowIndex), [0, 1]);
});
