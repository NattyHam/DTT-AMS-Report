import Papa from "papaparse";

import type { CSVRow } from "@/types/dataset";

/** "defects-july.csv" -> "defects-july_edited.csv"; a combined "3 files (...)" name becomes "combined_edited.csv". */
export function editedFileName(fileName: string): string {
  const base = /^\d+ files \(/.test(fileName) ? "combined" : fileName.replace(/\.csv$/i, "");
  return `${base}_edited.csv`;
}

/**
 * Downloads the rows as a new CSV file; the uploaded file is never touched.
 * Starts with a UTF-8 BOM so Excel shows Thai text correctly (the uploader strips it again).
 */
export function downloadCSV(rows: CSVRow[], columns: string[], fileName: string) {
  const csv = Papa.unparse(
    { fields: columns, data: rows.map((row) => columns.map((c) => row[c] ?? "")) },
    { newline: "\r\n" }
  );
  const url = URL.createObjectURL(new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
