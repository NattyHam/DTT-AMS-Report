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
| Data › Data Preview | All rows / rows with issues, filter by level and warning type, highlighted cells | shows AI warnings once the review ran |
| Dashboard › Statistics | Distribution, trend, SLA, status, company × severity (CRs excluded) | no |
| Dashboard › AI Insights | Recurring defect groups, root-cause groups, AI summary, why fixes did not hold, lessons learned | yes |

## Several months

Select several monthly CSV files at once on upload, or use **Add file** in the top bar to append another month. A single CSV that already spans several months works too. Rows belong to the month of their Creation Date/Time.

On Statistics, the **Period** filter picks one month (the latest by default), all months, or a custom date range; the **Company** filter narrows every number to one company while comparison charts keep all companies and highlight it. With 2+ months a **Monthly comparison** section appears and the KPI tiles show the change against the previous month.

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
- SLA checks use business hours 09:00–18:00 Mon–Fri, excluding Thai public holidays listed in `src/modules/domain/holidays.ts` (2026 and 2027; add new years there).
