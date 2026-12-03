/**
 * Measures the AI content check against its answer key (tests/fixtures/ai-july-2026.expected.json).
 *
 *   npm run eval:ai                  one run
 *   npm run eval:ai -- --runs 3      three runs: also shows how often the AI changes its answer
 *   npm run eval:ai -- --out r.json  also save the raw results
 *
 * Calls the provider set in .env.local exactly like /api/ai/content-check does, so it costs tokens.
 * Results are NOT cached, so every run is a fresh answer.
 */
import fs from "node:fs";
import path from "node:path";

import { getAIProvider } from "@/lib/ai/ai-provider-factory";
import { parseAIJson } from "@/lib/ai/json";
import { withRetry } from "@/lib/ai/retry";
import {
  CONTENT_CHECK_BATCH_SIZE,
  contentCheckWarnings,
  toContentCheckItem,
  type ContentCheckItem,
  type ContentCheckResult,
} from "@/modules/ai/content-check";
import {
  CONTENT_CHECK_SYSTEM_PROMPT,
  buildContentCheckPrompt,
  parseContentCheckReply,
} from "@/modules/ai/content-check-prompt";

import { loadCSV } from "../tests/helpers";

interface AIFixture {
  file: string;
  rows: Record<string, { expect: string[]; note: string }>;
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const RUNS = Math.max(1, Number(arg("runs") ?? 1));
const OUT = arg("out");

const fixture: AIFixture = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "tests", "fixtures", "ai-july-2026.expected.json"), "utf8")
);

/** "type" and "type->suggestion" keys for every AI warning of one row. */
function warningKeys(rowIndex: number, item: ContentCheckItem, result: ContentCheckResult | undefined): string[] {
  if (!result) return ["(no answer)"];
  return contentCheckWarnings(rowIndex, item, result).flatMap((w) => {
    const tag = w.level === "info" ? " (info)" : "";
    return w.suggestion ? [w.type + tag, `${w.type}->${w.suggestion}`] : [w.type + tag];
  });
}

const satisfied = (expected: string, keys: string[]) =>
  keys.some((k) => k === expected || k.replace(" (info)", "") === expected);

async function checkOnce(items: ContentCheckItem[]): Promise<{ results: Map<string, ContentCheckResult>; model: string }> {
  const provider = getAIProvider();
  const results = new Map<string, ContentCheckResult>();
  let model = "";
  for (let i = 0; i < items.length; i += CONTENT_CHECK_BATCH_SIZE) {
    const batch = items.slice(i, i + CONTENT_CHECK_BATCH_SIZE);
    const response = await withRetry(() =>
      provider.generate({
        systemPrompt: CONTENT_CHECK_SYSTEM_PROMPT,
        prompt: buildContentCheckPrompt(batch),
        jsonMode: true,
        temperature: 0,
        maxTokens: 1500 + batch.length * 450,
      })
    );
    model = response.model;
    parseContentCheckReply(parseAIJson(response.content), batch).forEach((r) => results.set(r.id, r));
    process.stdout.write(".");
  }
  return { results, model };
}

async function main() {
  const rows = loadCSV(fixture.file);
  const rowNumbers = Object.keys(fixture.rows).map(Number);
  const items = rowNumbers.map((n) => toContentCheckItem(rows[n - 1]));

  console.log(`AI eval: ${rowNumbers.length} rows from ${fixture.file}, ${RUNS} run(s), provider ${process.env.AI_PROVIDER || "groq"}`);

  const runs: string[][][] = []; // run -> row -> keys
  let model = "";
  for (let run = 0; run < RUNS; run++) {
    const { results, model: m } = await checkOnce(items);
    model = m;
    runs.push(items.map((item, i) => warningKeys(rowNumbers[i] - 1, item, results.get(item.id))));
  }
  console.log(`\nmodel: ${model}\n`);

  let expectedTotal = 0;
  let expectedHits = 0;
  let cleanRows = 0;
  let cleanRuns = 0;
  let stableRows = 0;
  const report: unknown[] = [];

  rowNumbers.forEach((n, i) => {
    const { expect, note } = fixture.rows[String(n)];
    const perRun = runs.map((r) => r[i]);
    const stable = perRun.every((keys) => keys.join("|") === perRun[0].join("|"));
    if (stable) stableRows += 1;

    let status: string;
    if (expect.length === 0) {
      cleanRows += 1;
      const quiet = perRun.filter((keys) => keys.length === 0).length;
      cleanRuns += quiet;
      status = quiet === RUNS ? "OK  " : quiet === 0 ? "FP  " : "FP? ";
    } else {
      const hits = expect.map((e) => perRun.filter((keys) => satisfied(e, keys)).length);
      expectedTotal += expect.length * RUNS;
      expectedHits += hits.reduce((a, b) => a + b, 0);
      const all = hits.every((h) => h === RUNS);
      const none = hits.every((h) => h === 0);
      status = all ? "OK  " : none ? "MISS" : "PART";
    }

    console.log(`${status} row ${String(n).padStart(2)}  ${stable ? "    " : "~   "}${note}`);
    if (status !== "OK  " || !stable) {
      console.log(`           expected: ${expect.join(", ") || "no AI warning"}`);
      perRun.forEach((keys, r) => console.log(`           run ${r + 1}:    ${keys.join(", ") || "no AI warning"}`));
    }
    report.push({ row: n, note, expect, runs: perRun, stable });
  });

  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "-");
  console.log("\nSummary");
  console.log(`  expected findings caught: ${expectedHits}/${expectedTotal} (${pct(expectedHits, expectedTotal)})`);
  console.log(`  clean rows left alone:    ${cleanRuns}/${cleanRows * RUNS} (${pct(cleanRuns, cleanRows * RUNS)})`);
  if (RUNS > 1) console.log(`  same answer every run:    ${stableRows}/${rowNumbers.length} rows (${pct(stableRows, rowNumbers.length)})  ~ marks rows that changed`);

  if (OUT) {
    fs.writeFileSync(OUT, JSON.stringify({ model, runs: RUNS, rows: report }, null, 2));
    console.log(`  raw results: ${OUT}`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
