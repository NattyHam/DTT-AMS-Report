"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import type { CSVRow, DatasetProfile } from "@/types/dataset";

import {
  CONTENT_CHECK_BATCH_SIZE,
  CONTENT_CHECK_VERSION,
  canContentCheck,
  contentCheckWarnings,
  hashText,
  toContentCheckItem,
  type ContentCheckItem,
  type ContentCheckResult,
} from "@/modules/ai/content-check";
import {
  buildInsightInput,
  type DashboardInsights,
  type InsightLanguage,
} from "@/modules/ai/insights";
import { detectIssues, type RowIssues } from "@/modules/data-quality/detect-issues";
import type { RowWarning } from "@/modules/data-quality/warnings";
import { analyzeRecurrence, selectGroupsForAI, type RecurrenceAnalysis } from "@/modules/insights/recurrence";
import { COLUMNS } from "@/modules/domain/defect-domain";
import { profileDataset } from "@/modules/profiling/profile-dataset";

/* ---------- result cache (survives page reloads, keyed by row content) ---------- */

const CACHE_KEY = `csv-ai:content-check:${CONTENT_CHECK_VERSION}`;
const CACHE_LIMIT = 5000;

function readCache(): Record<string, ContentCheckResult> {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? "{}");
  } catch {
    return {};
  }
}

function writeCache(results: Map<string, ContentCheckResult>) {
  try {
    const merged = { ...readCache(), ...Object.fromEntries(results) };
    const entries = Object.entries(merged).slice(-CACHE_LIMIT);
    localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Storage full or blocked: results still live in memory.
  }
}

/* ---------- saved insights & report notes (per dataset) ---------- */

// v2: groups are ranked by impact, so ids differ from v1.
const INSIGHTS_KEY = "csv-ai:insights:v2";
const REPORT_META_KEY = "csv-ai:report-meta:v1";
const PREPARED_BY_KEY = "csv-ai:prepared-by";

function readJSON<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: keep working from memory.
  }
}

/** Identifies a dataset by its rows (Tracking ID + creation time), so the same file finds its saved work. */
function datasetKey(rows: CSVRow[]): string {
  return hashText(`${rows.length}|${rows.map((r) => `${r[COLUMNS.trackingId] ?? ""}@${r[COLUMNS.creation] ?? ""}`).join("\n")}`);
}

/** Free text the report author adds to the PDF. */
export interface ReportMeta {
  title: string;
  preparedBy: string;
  /** Executive commentary shown on the first page. */
  notes: string;
}

/** Undo steps kept for cell edits. */
const HISTORY_LIMIT = 100;

/**
 * Rows with one cell set. A row that ends up equal to the file again goes back to the original
 * row object, so it no longer counts as an edited row.
 */
function withCell(rows: CSVRow[], originalRows: CSVRow[], rowIndex: number, column: string, value: string): CSVRow[] {
  const changed = { ...rows[rowIndex], [column]: value };
  const original = originalRows[rowIndex];
  const next = rows.slice();
  next[rowIndex] =
    original && Object.keys(changed).every((c) => (changed[c] ?? "") === (original[c] ?? "")) ? original : changed;
  return next;
}

const DEFAULT_REPORT_META: ReportMeta = { title: "AMS Monthly Defect Report", preparedBy: "", notes: "" };

/* ---------- types ---------- */

export type RunStatus = "idle" | "running" | "done" | "error";

export interface ContentCheckState {
  status: RunStatus;
  /** Unique row contents that can be checked. */
  total: number;
  /** How many of them have a result. */
  checked: number;
  error: string | null;
  model: string | null;
}

export interface InsightsState {
  status: RunStatus;
  data: DashboardInsights | null;
  error: string | null;
}

interface WorkspaceValue {
  rows: CSVRow[];
  profile: DatasetProfile | null;
  loadDataset: (rows: CSVRow[], profile: DatasetProfile) => void;

  /** Rows as they were loaded from the file(s); `rows` holds the edited copy. */
  originalRows: CSVRow[];
  /** Sets one cell; every check and statistic runs again on the edited rows. */
  updateCell: (rowIndex: number, column: string, value: string) => void;
  /** Puts one edited cell back to its value from the file (can be undone). */
  revertCell: (rowIndex: number, column: string) => void;
  /** Puts every edited cell back to its value from the file (can be undone). */
  discardEdits: () => void;
  /** Reverts the last edit or discard. */
  undo: () => void;
  /** What `undo` would revert, or null when there is nothing to undo. */
  undoLabel: string | null;
  isCellEdited: (rowIndex: number, column: string) => boolean;
  /** Number of cells that differ from the file. */
  editCount: number;

  rowItems: ContentCheckItem[];
  checkResults: Map<string, ContentCheckResult>;
  check: ContentCheckState;
  runCheck: () => void;
  cancelCheck: () => void;

  aiWarnings: RowWarning[];
  issues: Map<number, RowIssues>;
  recurrence: RecurrenceAnalysis;

  insights: InsightsState;
  insightLanguage: InsightLanguage;
  setInsightLanguage: (language: InsightLanguage) => void;
  runInsights: () => void;
  /** Per-group on-demand AI analysis. */
  analyzeGroup: (groupId: string) => void;
  groupRuns: Record<string, { status: RunStatus; error: string | null }>;

  reportMeta: ReportMeta;
  setReportMeta: (meta: ReportMeta) => void;
}

const WorkspaceContext = createContext<WorkspaceValue | null>(null);

export function useWorkspace(): WorkspaceValue {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("useWorkspace must be used inside <WorkspaceProvider>.");
  return value;
}

async function postJSON<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${response.status}).`);
  }
  return data as T;
}

/* ---------- provider ---------- */

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [rows, setRows] = useState<CSVRow[]>([]);
  const [profile, setProfile] = useState<DatasetProfile | null>(null);
  const [originalRows, setOriginalRows] = useState<CSVRow[]>([]);

  const [checkResults, setCheckResults] = useState<Map<string, ContentCheckResult>>(new Map());
  const [checkRun, setCheckRun] = useState<Omit<ContentCheckState, "total" | "checked">>({
    status: "idle",
    error: null,
    model: null,
  });
  const abortRef = useRef<AbortController | null>(null);

  const [insights, setInsights] = useState<InsightsState>({ status: "idle", data: null, error: null });
  const [reportMeta, setReportMetaState] = useState<ReportMeta>(DEFAULT_REPORT_META);
  const [groupRuns, setGroupRuns] = useState<Record<string, { status: RunStatus; error: string | null }>>({});

  const setReportMeta = useCallback(
    (meta: ReportMeta) => {
      setReportMetaState(meta);
      writeJSON(`${REPORT_META_KEY}:${datasetKey(rows)}`, meta);
      if (meta.preparedBy) writeJSON(PREPARED_BY_KEY, meta.preparedBy);
    },
    [rows]
  );
  const [insightLanguage, setInsightLanguage] = useState<InsightLanguage>("en");

  const rowItems = useMemo(() => rows.map(toContentCheckItem), [rows]);

  const uniqueItems = useMemo(() => {
    const map = new Map<string, ContentCheckItem>();
    rowItems.filter(canContentCheck).forEach((item) => map.set(item.id, item));
    return [...map.values()];
  }, [rowItems]);

  const check: ContentCheckState = {
    ...checkRun,
    total: uniqueItems.length,
    checked: uniqueItems.filter((item) => checkResults.has(item.id)).length,
  };

  const loadDataset = useCallback((nextRows: CSVRow[], nextProfile: DatasetProfile) => {
    abortRef.current?.abort();
    const key = datasetKey(nextRows);
    setRows(nextRows);
    setOriginalRows(nextRows);
    setHistory([]);
    setProfile(nextProfile);
    setCheckRun({ status: "idle", error: null, model: null });
    setGroupRuns({});

    // Insights and report notes saved for this exact dataset come back after a reload.
    const savedInsights = readJSON<DashboardInsights>(`${INSIGHTS_KEY}:${key}`);
    setInsights(savedInsights ? { status: "done", data: savedInsights, error: null } : { status: "idle", data: null, error: null });
    setReportMetaState(
      readJSON<ReportMeta>(`${REPORT_META_KEY}:${key}`) ?? {
        ...DEFAULT_REPORT_META,
        preparedBy: readJSON<string>(PREPARED_BY_KEY) ?? "",
      }
    );

    // Show results from earlier runs on identical rows right away.
    const cache = readCache();
    const cached = new Map<string, ContentCheckResult>();
    nextRows.map(toContentCheckItem).forEach((item) => {
      if (cache[item.id]) cached.set(item.id, cache[item.id]);
    });
    setCheckResults(cached);
  }, []);

  const runCheck = useCallback(async () => {
    const pending = uniqueItems.filter((item) => !checkResults.has(item.id));
    if (pending.length === 0 || checkRun.status === "running") {
      if (pending.length === 0) setCheckRun((s) => ({ ...s, status: "done" }));
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setCheckRun({ status: "running", error: null, model: null });

    const collected = new Map(checkResults);

    // Rows the model skips in its reply are queued once more at the end.
    const queue = [...pending];
    const retried = new Set<string>();

    try {
      while (queue.length > 0) {
        const batch = queue.splice(0, CONTENT_CHECK_BATCH_SIZE);
        const { results, model } = await postJSON<{ results: ContentCheckResult[]; model: string }>(
          "/api/ai/content-check",
          { items: batch },
          controller.signal
        );

        results.forEach((result) => collected.set(result.id, result));
        batch.forEach((item) => {
          if (!collected.has(item.id) && !retried.has(item.id)) {
            retried.add(item.id);
            queue.push(item);
          }
        });

        setCheckResults(new Map(collected));
        setCheckRun((s) => ({ ...s, model }));
        writeCache(collected);
      }

      setCheckRun((s) => ({ ...s, status: "done" }));
    } catch (error) {
      if (controller.signal.aborted) {
        setCheckRun((s) => ({ ...s, status: "idle" }));
      } else {
        setCheckRun((s) => ({
          ...s,
          status: "error",
          error: error instanceof Error ? error.message : "AI check failed.",
        }));
      }
    }
  }, [uniqueItems, checkResults, checkRun.status]);

  const cancelCheck = useCallback(() => abortRef.current?.abort(), []);

  /* ---------- editing ---------- */

  /** Rows before each change, newest last. Snapshots share unchanged row objects, so they stay small. */
  const [history, setHistory] = useState<{ rows: CSVRow[]; label: string }[]>([]);

  const applyRows = useCallback(
    (next: CSVRow[]) => {
      if (!profile) return;
      setRows(next);
      setProfile(profileDataset(next, profile.fileName));
    },
    [profile]
  );

  const updateCell = useCallback(
    (rowIndex: number, column: string, value: string) => {
      if (!profile || !rows[rowIndex] || (rows[rowIndex][column] ?? "") === value) return;
      const next = withCell(rows, originalRows, rowIndex, column, value);
      setHistory((h) => [...h, { rows, label: `${column} on row ${rowIndex + 1}` }].slice(-HISTORY_LIMIT));
      applyRows(next);
    },
    [rows, originalRows, profile, applyRows]
  );

  /** Puts one cell back to its value from the file; one undo step like any edit. */
  const revertCell = useCallback(
    (rowIndex: number, column: string) => {
      if (!profile || !rows[rowIndex] || !originalRows[rowIndex]) return;
      if ((rows[rowIndex][column] ?? "") === (originalRows[rowIndex][column] ?? "")) return;

      const next = withCell(rows, originalRows, rowIndex, column, originalRows[rowIndex][column] ?? "");
      setHistory((h) => [...h, { rows, label: `Revert ${column} on row ${rowIndex + 1}` }].slice(-HISTORY_LIMIT));
      applyRows(next);
    },
    [rows, originalRows, profile, applyRows]
  );

  // Discarding is itself one undo step, so a mis-click does not lose the work.
  const discardEdits = useCallback(() => {
    if (!profile || rows === originalRows) return;
    setHistory((h) => [...h, { rows, label: "Discard all changes" }].slice(-HISTORY_LIMIT));
    applyRows(originalRows);
  }, [rows, originalRows, profile, applyRows]);

  const undo = useCallback(() => {
    const last = history.at(-1);
    if (!last) return;
    setHistory(history.slice(0, -1));
    applyRows(last.rows);
  }, [history, applyRows]);

  const undoLabel = history.at(-1)?.label ?? null;

  const isCellEdited = useCallback(
    (rowIndex: number, column: string) =>
      rows[rowIndex] !== originalRows[rowIndex] &&
      (rows[rowIndex]?.[column] ?? "") !== (originalRows[rowIndex]?.[column] ?? ""),
    [rows, originalRows]
  );

  const editCount = useMemo(() => {
    let count = 0;
    rows.forEach((row, i) => {
      const original = originalRows[i];
      if (row === original || !original) return;
      Object.keys(row).forEach((c) => {
        if ((row[c] ?? "") !== (original[c] ?? "")) count += 1;
      });
    });
    return count;
  }, [rows, originalRows]);

  // Edits live only in this tab until saved as a copy: warn before leaving.
  useEffect(() => {
    if (editCount === 0) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [editCount]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const aiWarnings = useMemo(
    () =>
      rowItems.flatMap((item, rowIndex) => {
        const result = checkResults.get(item.id);
        return result ? contentCheckWarnings(rowIndex, item, result) : [];
      }),
    [rowItems, checkResults]
  );

  const issues = useMemo(
    () => (profile ? detectIssues(rows, profile, aiWarnings) : new Map<number, RowIssues>()),
    [rows, profile, aiWarnings]
  );

  const recurrence = useMemo(() => analyzeRecurrence(rows), [rows]);

  /** Builds the AI request for the given recurrence groups. */
  const insightInput = useCallback(
    (groupIds: string[]) => {
      const results = rowItems.map((item) => checkResults.get(item.id) ?? null);
      const hasCheck = results.some(Boolean);
      return buildInsightInput(
        rows,
        recurrence,
        hasCheck ? results.map((r) => r?.rootCause ?? null) : null,
        hasCheck
          ? results.map((r) =>
              r !== null &&
              [r.immediate.verdict, r.longTerm.verdict].some((v) => v === "unrelated" || v === "not_resolution")
            )
          : null,
        groupIds
      );
    },
    [rows, rowItems, checkResults, recurrence]
  );

  const saveInsights = useCallback(
    (data: DashboardInsights) => {
      setInsights({ status: "done", data, error: null });
      writeJSON(`${INSIGHTS_KEY}:${datasetKey(rows)}`, data);
    },
    [rows]
  );

  /** Main run: summary, lessons, and the most impactful groups. Keeps groups analysed on demand. */
  const runInsights = useCallback(async () => {
    if (recurrence.groups.length === 0) return;
    setInsights((s) => ({ ...s, status: "running", error: null }));

    const { ids } = selectGroupsForAI(recurrence.groups);
    try {
      const data = await postJSON<DashboardInsights>("/api/ai/insights", {
        input: insightInput(ids),
        language: insightLanguage,
      });
      const kept = (insights.data?.recurrences ?? []).filter((r) => !ids.includes(r.id));
      saveInsights({ ...data, recurrences: [...data.recurrences, ...kept] });
    } catch (error) {
      setInsights((s) => ({
        ...s,
        status: "error",
        error: error instanceof Error ? error.message : "AI insights failed.",
      }));
    }
  }, [recurrence, insightInput, insightLanguage, insights.data, saveInsights]);

  /** On demand: analyse one more group and add it to the saved insights. */
  const analyzeGroup = useCallback(
    async (groupId: string) => {
      setGroupRuns((s) => ({ ...s, [groupId]: { status: "running", error: null } }));
      try {
        const data = await postJSON<DashboardInsights>("/api/ai/insights", {
          input: insightInput([groupId]),
          language: insightLanguage,
          mode: "groups",
        });
        const base: DashboardInsights = insights.data ?? {
          summary: "",
          keyFindings: [],
          recurrences: [],
          lessons: [],
          model: data.model,
          generatedAt: data.generatedAt,
        };
        saveInsights({
          ...base,
          recurrences: [...base.recurrences.filter((r) => r.id !== groupId), ...data.recurrences],
        });
        setGroupRuns((s) => ({ ...s, [groupId]: { status: "done", error: null } }));
      } catch (error) {
        setGroupRuns((s) => ({
          ...s,
          [groupId]: { status: "error", error: error instanceof Error ? error.message : "AI analysis failed." },
        }));
      }
    },
    [insightInput, insightLanguage, insights.data, saveInsights]
  );

  const value: WorkspaceValue = {
    rows,
    profile,
    loadDataset,
    originalRows,
    updateCell,
    revertCell,
    discardEdits,
    undo,
    undoLabel,
    isCellEdited,
    editCount,
    rowItems,
    checkResults,
    check,
    runCheck,
    cancelCheck,
    aiWarnings,
    issues,
    recurrence,
    insights,
    insightLanguage,
    setInsightLanguage,
    runInsights,
    analyzeGroup,
    groupRuns,
    reportMeta,
    setReportMeta,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
