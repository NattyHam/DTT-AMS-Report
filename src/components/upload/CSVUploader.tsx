"use client";

import { useRef, useState } from "react";
import Papa from "papaparse";
import { FileSpreadsheet, FilePlus2, Upload } from "lucide-react";

import { buttonClass } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { profileDataset } from "@/modules/profiling/profile-dataset";
import type { CSVRow, DatasetProfile } from "@/types/dataset";

interface Props {
  /** `sources` holds the file name of every row, so the same defect in two monthly files is recognised. */
  onDataLoaded: (rows: CSVRow[], profile: DatasetProfile, sources: string[]) => void;
  /**
   * "drop" = large drop zone (empty state), "replace" = compact replace button,
   * "append" = compact button that adds the files to the rows already loaded.
   */
  variant?: "drop" | "replace" | "append";
  /** Rows and name already loaded; used by "append". */
  current?: { rows: CSVRow[]; fileName: string; sources: string[] };
}

interface Parsed {
  name: string;
  rows: CSVRow[];
  headers: string[];
  /** File of each row; defaults to `name`. Set for data that was already combined. */
  sources?: string[];
}

function parseFile(file: File): Promise<Parsed> {
  return new Promise((resolve, reject) => {
    if (!file.name.toLowerCase().endsWith(".csv")) {
      reject(new Error(`${file.name} is not a .csv file.`));
      return;
    }
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: "greedy",
      dynamicTyping: false,
      transformHeader: (header) => header.replace(/^﻿/, "").trim(),
      complete: (result) => {
        if (result.errors.length > 0) {
          const first = result.errors[0];
          reject(new Error(`${file.name}, row ${(first.row ?? 0) + 2}: ${first.message}`));
          return;
        }
        resolve({ name: file.name, rows: result.data as CSVRow[], headers: result.meta.fields ?? [] });
      },
      error: (err) => reject(new Error(`${file.name}: ${err.message}`)),
    });
  });
}

/** Several monthly files become one dataset; rows keep every column of every file. */
function combine(parts: Parsed[]): { rows: CSVRow[]; sources: string[]; name: string; warning: string | null } {
  const headers = parts[0]?.headers ?? [];
  const mismatched = parts.filter((p) => p.headers.join("|") !== headers.join("|")).map((p) => p.name);
  const allHeaders = [...new Set(parts.flatMap((p) => p.headers))];

  const rows = parts.flatMap((p) =>
    p.rows.map((row) => Object.fromEntries(allHeaders.map((h) => [h, row[h] ?? ""])) as CSVRow)
  );

  const sources = parts.flatMap((p) => p.rows.map((_, i) => p.sources?.[i] ?? p.name));

  // A previous combined name ("2 files (a.csv, b.csv)") is unpacked so names never nest.
  const names = parts.flatMap((p) => p.name.match(/^\d+ files \((.*)\)$/)?.[1].split(", ") ?? [p.name]);

  return {
    rows,
    sources,
    name: names.length === 1 ? names[0] : `${names.length} files (${names.join(", ")})`,
    warning: mismatched.length ? `Columns differ in: ${mismatched.join(", ")}. Missing columns are left empty.` : null,
  };
}

export default function CSVUploader({ onDataLoaded, variant = "drop", current }: Props) {
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFiles(fileList: FileList | File[]) {
    const files = [...fileList];
    if (files.length === 0) return;
    setError("");
    setNotice("");
    setLoading(true);

    try {
      const parsed = await Promise.all(files.map(parseFile));
      if (variant === "append" && current) {
        parsed.unshift({ name: current.fileName, rows: current.rows, headers: Object.keys(current.rows[0] ?? {}), sources: current.sources });
      }
      const { rows, sources, name, warning } = combine(parsed);
      if (rows.length === 0) throw new Error("The CSV file contains no data.");
      if (warning) setNotice(warning);
      onDataLoaded(rows, profileDataset(rows, name), sources);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read the file.");
    } finally {
      setLoading(false);
    }
  }

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept=".csv,text/csv"
      multiple
      className="hidden"
      onChange={(e) => {
        if (e.target.files) handleFiles(e.target.files);
        e.target.value = "";
      }}
    />
  );

  if (variant !== "drop") {
    const message = error || notice;
    return (
      <div className="flex items-center gap-2">
        {message && (
          <span className={cn("max-w-64 truncate text-xs", error ? "text-red-800" : "text-amber-700")} title={message}>
            {message}
          </span>
        )}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className={buttonClass.secondary}
          title={variant === "append" ? "Add another month's CSV to the current data" : "Replace the data with new CSV file(s)"}
        >
          {variant === "append" ? <FilePlus2 /> : <Upload />}
          {loading ? "Loading..." : variant === "append" ? "Add file" : "Replace"}
        </button>
        {input}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files) handleFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex min-h-64 cursor-pointer flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed bg-white p-10 text-center transition-colors",
          dragging ? "border-brand-500 bg-brand-50" : "border-zinc-300 hover:border-brand-400 hover:bg-zinc-50"
        )}
      >
        <div className="flex size-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
          <FileSpreadsheet className="size-7" />
        </div>
        <div>
          <p className="font-semibold text-ink">
            {loading ? "Reading files..." : "Drop your defect report CSV here"}
          </p>
          <p className="mt-1 text-sm text-zinc-500">
            or click to choose. Select several monthly files at once to compare months.
          </p>
        </div>
        {input}
      </label>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{notice}</p>}
    </div>
  );
}
