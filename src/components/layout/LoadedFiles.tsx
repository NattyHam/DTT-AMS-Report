"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, FileSpreadsheet, Search } from "lucide-react";

import { useWorkspace } from "@/components/workspace/workspace-context";
import { monthKeyLabel } from "@/modules/data-quality/carry-over";
import { cn } from "@/lib/utils";

interface FileInfo {
  name: string;
  rows: number;
  reportMonth: string | null;
  /** Rows of this file whose defect was already listed in an earlier file. */
  carriedIn: number;
}

/** Search box appears once the list is longer than this. */
const SEARCH_FROM = 6;

/**
 * The uploaded file name in the header. With several files it becomes a button that lists every
 * file with its report month and row count, so a long combined name never has to be read.
 */
export default function LoadedFiles() {
  const { rowSources, carryOver, profile } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const box = useRef<HTMLDivElement>(null);

  const files = useMemo<FileInfo[]>(() => {
    const byName = new Map<string, FileInfo>();
    rowSources.forEach((name, i) => {
      const info = byName.get(name) ?? { name, rows: 0, reportMonth: carryOver.reportMonth.get(name) ?? null, carriedIn: 0 };
      info.rows += 1;
      const chain = carryOver.chains.get(i);
      if (chain && chain[0] !== i) info.carriedIn += 1;
      byName.set(name, info);
    });
    // Oldest report first; files with no readable month keep their upload order at the end.
    const order = [...byName.keys()];
    return [...byName.values()].sort(
      (a, b) => (a.reportMonth ?? "9999").localeCompare(b.reportMonth ?? "9999") || order.indexOf(a.name) - order.indexOf(b.name)
    );
  }, [rowSources, carryOver]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!profile) return null;

  if (files.length <= 1) {
    return (
      <span className="flex min-w-0 items-center gap-3">
        <FileSpreadsheet className="size-4 shrink-0 text-brand-600" />
        <span className="max-w-md truncate text-sm font-medium" title={profile.fileName}>{profile.fileName}</span>
      </span>
    );
  }

  const q = query.trim().toLowerCase();
  const shown = q ? files.filter((f) => f.name.toLowerCase().includes(q) || monthKeyLabel(f.reportMonth).toLowerCase().includes(q)) : files;
  const months = new Set(files.map((f) => f.reportMonth).filter(Boolean)).size;

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-medium hover:bg-zinc-100"
      >
        <FileSpreadsheet className="size-4 shrink-0 text-brand-600" />
        {files.length} files
        <ChevronDown className={cn("size-4 text-zinc-500 transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Uploaded files"
          className="absolute left-0 top-full z-30 mt-1 w-[28rem] max-w-[calc(100vw-2rem)] rounded-xl border border-zinc-200 bg-white shadow-lg"
        >
          <div className="border-b border-zinc-100 px-4 py-2.5">
            <p className="text-sm font-medium text-ink">Uploaded files</p>
            <p className="text-xs text-zinc-500">
              {files.length} files · {months} report month{months === 1 ? "" : "s"} · oldest report first
            </p>
          </div>

          {files.length > SEARCH_FROM && (
            <div className="border-b border-zinc-100 px-3 py-2">
              <label className="flex items-center gap-2 rounded-lg border border-zinc-200 px-2 py-1.5">
                <Search className="size-4 text-zinc-400" />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Find a file or month"
                  className="w-full bg-transparent text-sm outline-none"
                />
              </label>
            </div>
          )}

          <ul className="max-h-80 overflow-y-auto py-1">
            {shown.map((f) => (
              <li key={f.name} className="flex items-start gap-3 px-4 py-2 hover:bg-zinc-50">
                <FileSpreadsheet className="mt-0.5 size-4 shrink-0 text-zinc-400" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-ink" title={f.name}>{f.name}</p>
                  <p className="text-xs text-zinc-500">
                    {f.reportMonth ? `${monthKeyLabel(f.reportMonth)} report` : "Report month unknown"}
                    {f.carriedIn > 0 && ` · ${f.carriedIn} carried over from earlier files`}
                  </p>
                </div>
                <span className="shrink-0 text-xs tabular-nums text-zinc-500">{f.rows.toLocaleString()} rows</span>
              </li>
            ))}
            {shown.length === 0 && <li className="px-4 py-3 text-sm text-zinc-500">No file matches “{query}”.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
