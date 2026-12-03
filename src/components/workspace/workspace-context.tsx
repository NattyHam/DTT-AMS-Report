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
import { analyzeCarryOver, statRowIndexes, type CarryOverAnalysis } from "@/modules/data-quality/carry-over";
import { detectIssues, type RowIssues } from "@/modules/data-quality/detect-issues";
import { LEVEL_ORDER, type RowWarning } from "@/modules/data-quality/warnings";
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

/* ---------- unsaved edits (per dataset) ---------- */

const EDITS_KEY = "csv-ai:edits:v1";

interface SavedEdits {
  savedAt: string;
  /** [row index, column, value] for every cell that differs from the file. */
  cells: [number, string, string][];
}

function diffCells(rows: CSVRow[], originalRows: CSVRow[]): SavedEdits["cells"] {
  const cells: SavedEdits["cells"] = [];
  rows.forEach((row, i) => {
    const original = originalRows[i];
    if (!original || row === original) return;
    Object.keys(row).forEach((c) => {
      if ((row[c] ?? "") !== (original[c] ?? "")) cells.push([i, c, row[c] ?? ""]);
    });
  });
  return cells;
}

/* ---------- dismissed warnings (all datasets: a defect keeps its dismissals in every monthly file) ---------- */

const DISMISSED_KEY = "csv-ai:dismissed:v1";
const DISMISSED_LIMIT = 5000;

export interface Dismissal {
  reason: string;
  /** ISO time. */
  at: string;
}

/** A warning that the user dismissed, with why. */
export interface DismissedWarning {
  warning: RowWarning;
  dismissal: Dismissal;
}

/**
 * Identifies one warning on one defect across files and sessions: the defect (Tracking ID +
 * creation time, or its description when there is no ID), the check, and the value it is about.
 * Editing that value brings the warning back.
 */
function dismissKey(row: CSVRow | undefined, warning: RowWarning): string {
  if (!row) return "";
  const id = (row[COLUMNS.trackingId] ?? "").trim();
  const created = (row[COLUMNS.creation] ?? "").trim();
  const defect = id ? `${id}@${created}` : `#${(row[COLUMNS.description] ?? "").trim()}@${created}`;
  const column = warning.columns[0] ?? "";
  return hashText(`${defect}|${warning.type}|${column}|${column ? row[column] ?? "" : ""}`);
}

/** One cell change of a multi-cell edit. */
export interface CellChange {
  rowIndex: number;
  column: string;
  value: string;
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
function withCells(rows: CSVRow[], originalRows: CSVRow[], changes: CellChange[]): CSVRow[] {
  const next = rows.slice();
  changes.forEach(({ rowIndex, column, value }) => {
    if (next[rowIndex]) next[rowIndex] = { ...next[rowIndex], [column]: value };
  });
  new Set(changes.map((c) => c.rowIndex)).forEach((i) => {
    const original = originalRows[i];
    const changed = next[i];
    if (original && changed && Object.keys(changed).every((c) => (changed[c] ?? "") === (original[c] ?? ""))) {
      next[i] = original;
    }
  });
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
  /** Every row of every loaded file; the data checks and Data Preview use these. */
  rows: CSVRow[];
  profile: DatasetProfile | null;
  /** `sources`: file name of each row (several monthly files can be loaded together). */
  loadDataset: (rows: CSVRow[], profile: DatasetProfile, sources?: string[]) => void;
  /** File name of each row. */
  rowSources: string[];
  /** Defects that appear in more than one monthly file. */
  carryOver: CarryOverAnalysis;
  /**
   * Rows for statistics, insights and the report: each defect once, from the latest report
   * (older copies of a carried-over defect are left out). Same as `rows` for a single file.
   */
  statRows: CSVRow[];
  /** `rowItems` matching `statRows`. */
  statItems: ContentCheckItem[];
  /**
   * Like `statRows`, but each carried-over defect as the report of its creation month recorded it,
   * so a past month shows the numbers its own report had. Same rows as `statRows` when nothing is carried over.
   */
  reportedRows: CSVRow[];

  /** Rows as they were loaded from the file(s); `rows` holds the edited copy. */
  originalRows: CSVRow[];
  /** Sets one cell; every check and statistic runs again on the edited rows. */
  updateCell: (rowIndex: number, column: string, value: string) => void;
  /** Sets several cells as one undo step (bulk fixes). */
  updateCells: (changes: CellChange[], label: string) => void;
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
  /** Set when unsaved edits from an earlier session were put back on load. */
  restoredEdits: { count: number; savedAt: string } | null;
  clearRestoredNotice: () => void;

  rowItems: ContentCheckItem[];
  checkResults: Map<string, ContentCheckResult>;
  check: ContentCheckState;
  runCheck: () => void;
  cancelCheck: () => void;
  /** Edited rows whose AI review no longer matches their content (it ran on the old text). */
  aiStaleRows: number[];
  /** Runs the AI review only for the edited rows in `aiStaleRows`. */
  recheckEdited: () => void;

  aiWarnings: RowWarning[];
  /** Every warning except the dismissed ones; this is what all pages count. */
  issues: Map<number, RowIssues>;
  dismissed: DismissedWarning[];
  dismissWarning: (warning: RowWarning, reason: string) => void;
  restoreWarning: (warning: RowWarning) => void;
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
  const [rowSources, setRowSources] = useState<string[]>([]);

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

  const loadDataset = useCallback((nextRows: CSVRow[], nextProfile: DatasetProfile, sources?: string[]) => {
    abortRef.current?.abort();
    setRowSources(nextRows.map((_, i) => sources?.[i] ?? nextProfile.fileName));
    const key = datasetKey(nextRows);

    // Unsaved edits of this exact file come back after a reload or a closed tab.
    const saved = readJSON<SavedEdits>(`${EDITS_KEY}:${key}`);
    const restorable = (saved?.cells ?? []).filter(
      ([i, column, value]) => nextRows[i] && column in nextRows[i] && typeof value === "string"
    );
    if (saved && restorable.length) {
      const edited = withCells(nextRows, nextRows, restorable.map(([rowIndex, column, value]) => ({ rowIndex, column, value })));
      setRows(edited);
      setProfile(profileDataset(edited, nextProfile.fileName));
      setRestoredEdits({ count: restorable.length, savedAt: saved.savedAt });
    } else {
      setRows(nextRows);
      setProfile(nextProfile);
      setRestoredEdits(null);
    }
    setOriginalRows(nextRows);
    setHistory([]);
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

  const runCheckOn = useCallback(async (candidates: ContentCheckItem[]) => {
    const pending = candidates.filter((item) => !checkResults.has(item.id));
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
  }, [checkResults, checkRun.status]);

  const runCheck = useCallback(() => runCheckOn(uniqueItems), [runCheckOn, uniqueItems]);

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

  const updateCells = useCallback(
    (changes: CellChange[], label: string) => {
      const real = changes.filter((c) => rows[c.rowIndex] && (rows[c.rowIndex][c.column] ?? "") !== c.value);
      if (!profile || real.length === 0) return;
      setHistory((h) => [...h, { rows, label }].slice(-HISTORY_LIMIT));
      applyRows(withCells(rows, originalRows, real));
    },
    [rows, originalRows, profile, applyRows]
  );

  const updateCell = useCallback(
    (rowIndex: number, column: string, value: string) =>
      updateCells([{ rowIndex, column, value }], `${column} on row ${rowIndex + 1}`),
    [updateCells]
  );

  /** Puts one cell back to its value from the file; one undo step like any edit. */
  const revertCell = useCallback(
    (rowIndex: number, column: string) => {
      if (!profile || !rows[rowIndex] || !originalRows[rowIndex]) return;
      if ((rows[rowIndex][column] ?? "") === (originalRows[rowIndex][column] ?? "")) return;

      const next = withCells(rows, originalRows, [{ rowIndex, column, value: originalRows[rowIndex][column] ?? "" }]);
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

  const [restoredEdits, setRestoredEdits] = useState<{ count: number; savedAt: string } | null>(null);
  const clearRestoredNotice = useCallback(() => setRestoredEdits(null), []);

  // Unsaved edits are kept in this browser, per dataset, until they are discarded.
  const originalKey = useMemo(() => (originalRows.length ? datasetKey(originalRows) : null), [originalRows]);
  useEffect(() => {
    if (!originalKey) return;
    const key = `${EDITS_KEY}:${originalKey}`;
    const cells = diffCells(rows, originalRows);
    if (cells.length === 0) {
      try {
        localStorage.removeItem(key);
      } catch {
        // Storage blocked: nothing to clean up.
      }
      return;
    }
    writeJSON(key, { savedAt: new Date().toISOString(), cells } satisfies SavedEdits);
  }, [rows, originalRows, originalKey]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const aiWarnings = useMemo(
    () =>
      rowItems.flatMap((item, rowIndex) => {
        const result = checkResults.get(item.id);
        return result ? contentCheckWarnings(rowIndex, item, result) : [];
      }),
    [rowItems, checkResults]
  );

  /** Edited rows whose original content had an AI result but whose new content has none yet. */
  const aiStaleRows = useMemo(() => {
    const stale: number[] = [];
    rows.forEach((row, i) => {
      if (row === originalRows[i] || !originalRows[i]) return;
      const item = rowItems[i];
      if (!canContentCheck(item) || checkResults.has(item.id)) return;
      if (checkResults.has(toContentCheckItem(originalRows[i]).id)) stale.push(i);
    });
    return stale;
  }, [rows, originalRows, rowItems, checkResults]);

  const recheckEdited = useCallback(
    () => runCheckOn(aiStaleRows.map((i) => rowItems[i])),
    [runCheckOn, aiStaleRows, rowItems]
  );

  // Read lazily on the client only (the provider also renders on the server, without localStorage).
  const [dismissals, setDismissals] = useState<Record<string, Dismissal>>(() =>
    typeof window === "undefined" ? {} : readJSON<Record<string, Dismissal>>(DISMISSED_KEY) ?? {}
  );

  const saveDismissals = useCallback((next: Record<string, Dismissal>) => {
    const trimmed = Object.fromEntries(Object.entries(next).slice(-DISMISSED_LIMIT));
    setDismissals(trimmed);
    writeJSON(DISMISSED_KEY, trimmed);
  }, []);

  const dismissWarning = useCallback(
    (warning: RowWarning, reason: string) => {
      const key = dismissKey(rows[warning.rowIndex], warning);
      if (key) saveDismissals({ ...dismissals, [key]: { reason: reason.trim(), at: new Date().toISOString() } });
    },
    [rows, dismissals, saveDismissals]
  );

  const restoreWarning = useCallback(
    (warning: RowWarning) => {
      const key = dismissKey(rows[warning.rowIndex], warning);
      if (!(key in dismissals)) return;
      const next = { ...dismissals };
      delete next[key];
      saveDismissals(next);
    },
    [rows, dismissals, saveDismissals]
  );

  const carryOver = useMemo(() => analyzeCarryOver(rows, rowSources), [rows, rowSources]);

  const statIndexes = useMemo(() => statRowIndexes(rows, carryOver, "latest"), [rows, carryOver]);
  // Without carried-over defects both views are simply every row.
  const reportedRows = useMemo(
    () => (carryOver.chains.size === 0 ? rows : statRowIndexes(rows, carryOver, "reported").map((i) => rows[i])),
    [rows, carryOver]
  );
  const statRows = useMemo(
    () => (statIndexes.length === rows.length ? rows : statIndexes.map((i) => rows[i])),
    [rows, statIndexes]
  );
  const statItems = useMemo(
    () => (statIndexes.length === rowItems.length ? rowItems : statIndexes.map((i) => rowItems[i])),
    [rowItems, statIndexes]
  );

  const allIssues = useMemo(
    () =>
      profile
        ? detectIssues(rows, profile, aiWarnings, { sources: rowSources, carryOver })
        : new Map<number, RowIssues>(),
    [rows, profile, aiWarnings, rowSources, carryOver]
  );

  // Dismissed warnings leave every count; Data Preview still lists them on their own.
  const { issues, dismissed } = useMemo(() => {
    const kept = new Map<number, RowIssues>();
    const gone: DismissedWarning[] = [];
    allIssues.forEach((entry, rowIndex) => {
      const warnings = entry.warnings.filter((w) => {
        const dismissal = dismissals[dismissKey(rows[rowIndex], w)];
        if (dismissal) gone.push({ warning: w, dismissal });
        return !dismissal;
      });
      if (warnings.length === 0) return;
      const level = warnings.reduce((a, w) => (LEVEL_ORDER[w.level] < LEVEL_ORDER[a] ? w.level : a), warnings[0].level);
      kept.set(rowIndex, { rowIndex, warnings, level });
    });
    return { issues: kept, dismissed: gone };
  }, [allIssues, dismissals, rows]);

  // A carried-over defect must not look like a recurrence of itself.
  const recurrence = useMemo(() => analyzeRecurrence(statRows), [statRows]);

  /** Builds the AI request for the given recurrence groups. */
  const insightInput = useCallback(
    (groupIds: string[]) => {
      const results = statItems.map((item) => checkResults.get(item.id) ?? null);
      const hasCheck = results.some(Boolean);
      return buildInsightInput(
        statRows,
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
    [statRows, statItems, checkResults, recurrence]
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
    rowSources,
    carryOver,
    statRows,
    statItems,
    reportedRows,
    originalRows,
    updateCell,
    updateCells,
    revertCell,
    discardEdits,
    undo,
    undoLabel,
    isCellEdited,
    editCount,
    restoredEdits,
    clearRestoredNotice,
    rowItems,
    checkResults,
    check,
    runCheck,
    cancelCheck,
    aiStaleRows,
    recheckEdited,
    aiWarnings,
    issues,
    dismissed,
    dismissWarning,
    restoreWarning,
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
