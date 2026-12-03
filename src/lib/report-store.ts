/**
 * Hands the report data from the app tab to the report tab.
 * IndexedDB is shared by all tabs of the same origin and holds large datasets
 * (localStorage is limited to ~5 MB). Nothing leaves the browser.
 */
import type { ReportConfig } from "@/components/report/report-types";
import type { ContentCheckResult } from "@/modules/ai/content-check";
import type { RowIssues } from "@/modules/data-quality/detect-issues";
import type { DashboardInsights } from "@/modules/ai/insights";
import type { CSVRow } from "@/types/dataset";

export interface ReportPayload {
  createdAt: string;
  fileName: string;
  /** Rows for statistics: each defect once, with its latest status (older carried-over copies left out). */
  rows: CSVRow[];
  /** Each defect once, as its creation month's report recorded it; used when config.statusView is "reported". */
  reportedRows?: CSVRow[];
  /**
   * The app's warnings for every loaded row (dismissed ones already removed) and how many rows
   * were checked. Missing in reports saved before this existed: the report then re-runs the checks.
   */
  quality?: { issues: RowIssues[]; rowCount: number };
  config: ReportConfig;
  meta: { title: string; preparedBy: string; notes: string };
  insights: DashboardInsights | null;
  /** AI content review results for these rows, keyed by row-content id. */
  checkResults: Record<string, ContentCheckResult>;
}

const DB = "csv-ai-report";
const STORE = "payloads";
const KEEP = 10;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const request = fn(tx.objectStore(STORE));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        tx.oncomplete = () => db.close();
      })
  );
}

export async function saveReportPayload(payload: ReportPayload): Promise<string> {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  await run("readwrite", (s) => s.put(payload, id));

  // Keep only the latest few reports.
  const keys = (await run("readonly", (s) => s.getAllKeys())) as string[];
  const old = keys.sort().slice(0, Math.max(0, keys.length - KEEP));
  await Promise.all(old.map((k) => run("readwrite", (s) => s.delete(k))));

  return id;
}

export function loadReportPayload(id: string): Promise<ReportPayload | undefined> {
  return run("readonly", (s) => s.get(id) as IDBRequest<ReportPayload | undefined>);
}
