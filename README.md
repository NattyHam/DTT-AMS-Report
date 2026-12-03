# AMS Defect Report – CSV AI Analytics

Upload the monthly AMS defect log (CSV) to check its quality, review problem rows,
see statistics, and get AI insights on recurring defects.

## Run

```bash
npm install
npm run dev        # http://localhost:3000
```

`.env.local`:

```bash
AI_PROVIDER=groq            # groq (default) | gemini | ollama | mock
GROQ_API_KEY=...
GROQ_MODEL=openai/gpt-oss-120b
GEMINI_API_KEY=...          # only when AI_PROVIDER=gemini
GEMINI_MODEL=gemini-2.5-flash
OLLAMA_BASE_URL=http://localhost:11434   # only when AI_PROVIDER=ollama
OLLAMA_MODEL=qwen2.5:3b
```

## Pages

| Page | What it shows | AI? |
|---|---|---|
| Data › Quality & Profile | KPIs, rule checks, missing-value classification, column profile with allowed-value coverage, **AI content review** | AI review is optional |
| Data › Data Preview | All rows / rows with issues, filter by level and warning type, highlighted cells; edit mode, bulk "Apply suggestions", dismiss a warning with a reason | shows AI warnings once the review ran |
| Dashboard › Statistics | Distribution, trend, SLA, status, company × severity (CRs excluded) | no |
| Dashboard › AI Insights | Recurring defect groups, root-cause groups, AI summary, why fixes did not hold, lessons learned | yes |

## Several months

Select several monthly CSV files at once on upload, or use **Add file** in the top bar to append another month. A single CSV that already spans several months works too. Rows belong to the month of their Creation Date/Time.

On Statistics, the **Period** filter picks one month (the latest by default), all months, or a custom date range; the **Company** filter narrows every number to one company while comparison charts keep all companies and highlight it. With 2+ months a **Monthly comparison** section appears and the KPI tiles show the change against the previous month.

**Defects carried into the next month's file.** A defect still open at month end is listed again in the next file with the same Tracking ID and Creation Date/Time. When several monthly files are loaded together, those rows are recognised as one defect (only across different files; the same ID twice in one file, or with another creation time, is still a duplicate). Data Preview keeps every row and marks them "Carried Over"; Statistics, AI Insights and the PDF report count the defect once. Statistics and the PDF report offer two views of it: **As reported** (the status its creation month's report had, so a past month shows the same numbers as the report sent then; the default for a single month) and **Latest status** (how it ended up, from the newest file; the default for all months or a date range). AI Insights always uses the latest status. A defect that was Closed or Rejected in one file and appears again later is flagged ("Closed but Listed Again"). The Carry Forward column is not used for this: open issues within SLA are "Closed" there too.

Rows belong to the month of their Creation Date/Time, also when they cross into another month or year. The Month column may hold just the month ("July") or the month and year ("July 2026", "Jul-26", "7/2026"); when a year is written it is checked too.

## Editing and dismissing

- **Edit mode** (Data Preview): click a cell to change it; every check runs again at once. **Save as copy** downloads `<name>_edited.csv`; the uploaded file is never changed. Undo (Ctrl+Z) and per-cell revert work for every change.
- Unsaved edits are kept in this browser per file: upload the same file again (even after closing the tab) and they come back.
- **Apply suggestions** uses the suggested value of every warning shown with the current filters, one undo step. Rule suggestions are ticked, AI suggestions are not; the window re-checks the result and lists any new problem first. The fix window of a cell also offers to use a suggestion on all rows with the same problem.
- **Dismiss** a warning that is not a real problem; a reason is required. Dismissed warnings leave every count and report and are listed in the Dismissed tab, where they can be restored. They are remembered by Tracking ID + creation time, so they stay dismissed in other monthly files, until the value they are about changes.
- After editing a row that the AI already reviewed, **Re-check N edited rows with AI** sends only those rows.

## Tests

```bash
npm test                       # rule checks against the mock answer keys, date maths, AI reply parsing, bulk fixes
npm run eval:ai -- --runs 3    # real AI calls (costs tokens): hit rate, false alarms, and how often answers change
```

Answer keys: `mock-data/expected-*.md` (for people) and `tests/fixtures/*.expected.json` (for the tests).
Edit the mock CSVs in a text editor: saving them from Excel rewrites dates.

## How the AI is used

1. **Content review** (`/api/ai/content-check`): per row, checks Defect Type vs description,
   Severity vs impact, whether Immediate / Long Term Resolutions are real resolutions,
   whether the description is specific enough, and whether description, resolutions and Status
   contradict each other; also assigns a root-cause group. Rows with identical content are sent once, in batches of 12,
   one batch at a time (progress, stop / continue). Results are cached in the browser's localStorage.
2. **Insights** (`/api/ai/insights`): recurring groups are found **without AI**
   (`src/modules/insights/recurrence.ts`); only their aggregated statistics are sent to the AI
   for interpretation (English or Thai).

## Where things live

```
src/modules/domain/         business vocabulary: columns, severities, statuses, defect types, SLA targets, root-cause groups
src/modules/data-quality/   rule checks + warning catalog (every warning type is defined once in warnings.ts)
src/modules/profiling/      column profile and missing-value classification
src/modules/dashboard/      statistics for the dashboard
src/modules/insights/       recurrence detection
src/modules/ai/             AI prompts, definitions, response parsing
src/lib/ai/                 providers (Groq, Gemini, Ollama, mock), retry, JSON parsing
src/components/workspace/   shared state (dataset, AI review, insights)
```

Business rules worth knowing:
- A row is a Change Request **only by Status** (`14_CR_…`, `16_CR_…`), not by Defect Type 15.
- SLA checks use business hours 09:00–18:00 Mon–Fri, excluding Thai public holidays listed in `src/modules/domain/holidays.ts` (2026 and 2027; add new years there). When the data reaches a year without a calendar, Quality & Profile says so and SLA messages note that only weekends were excluded.
- SLA is checked both ways: "Within" although a target was missed, and "Beyond" although both targets were met.
- A Resolution Date on a status that is still open (02, 03, 05, 19, 20) is flagged.
- Dates are read as D/M/YYYY [H:MM [AM/PM]] or ISO. An unreadable date says why (31/6, hour 25, Excel date number) and suggests a fix when the intent is certain; a year outside 2000 – next year is flagged (with the Gregorian date when it looks like a Buddhist year).
