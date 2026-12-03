/** Shared helpers for the tests: load a mock CSV the same way the uploader does and run the checks. */
import fs from "node:fs";
import path from "node:path";
import Papa from "papaparse";

import type { CSVRow } from "@/types/dataset";
import { detectIssues } from "@/modules/data-quality/detect-issues";
import { profileDataset } from "@/modules/profiling/profile-dataset";

export const MOCK_DIR = path.join(process.cwd(), "mock-data");

export function loadCSV(fileName: string): CSVRow[] {
  const text = fs.readFileSync(path.join(MOCK_DIR, fileName), "utf8");
  const result = Papa.parse<CSVRow>(text, {
    header: true,
    skipEmptyLines: "greedy",
    dynamicTyping: false,
    transformHeader: (h) => h.replace(/^﻿/, "").trim(),
  });
  if (result.errors.length) throw new Error(`${fileName}: ${result.errors[0].message}`);
  return result.data;
}

/** "type:column" for every rule / profile warning of each row (row numbers start at 1), sorted. */
export function ruleWarningsByRow(rows: CSVRow[], today = new Date(2026, 11, 2)): Record<number, string[]> {
  // Fixed "today" so the unlikely-year check does not depend on when the tests run.
  const issues = detectIssues(rows, profileDataset(rows, "test.csv"), [], { today });
  const out: Record<number, string[]> = {};
  rows.forEach((_, i) => {
    out[i + 1] = (issues.get(i)?.warnings ?? []).map((w) => `${w.type}:${w.columns[0] ?? "row"}`).sort();
  });
  return out;
}
