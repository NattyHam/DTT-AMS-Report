import { NextResponse } from "next/server";

import { getAIProvider } from "@/lib/ai/ai-provider-factory";
import { parseAIJson } from "@/lib/ai/json";
import { withRetry } from "@/lib/ai/retry";
import type { InsightInput, InsightLanguage } from "@/modules/ai/insights";
import {
  buildInsightsPrompt,
  buildInsightsSystemPrompt,
  parseInsightsReply,
} from "@/modules/ai/insights-prompt";

/** Interprets pre-computed recurrence statistics. The client never sends raw rows here. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    input?: InsightInput;
    language?: InsightLanguage;
    /** "groups" = analyse only the groups sent (on demand), without summary and lessons. */
    mode?: "full" | "groups";
  } | null;

  const input = body?.input;

  if (!input || !Array.isArray(input.groups) || input.groups.length === 0) {
    return NextResponse.json(
      { error: "No recurring defect groups to analyse." },
      { status: 400 }
    );
  }

  const language: InsightLanguage = body?.language === "th" ? "th" : "en";
  const mode = body?.mode === "groups" ? "groups" : "full";

  try {
    const provider = getAIProvider();

    const response = await withRetry(() =>
      provider.generate({
        systemPrompt: buildInsightsSystemPrompt(language, mode),
        prompt: buildInsightsPrompt(input),
        jsonMode: true,
        temperature: 0.2,
        maxTokens: mode === "groups" ? 2500 : 6000,
      })
    );

    const insights = parseInsightsReply(
      parseAIJson(response.content),
      input.groups.map((g) => g.id),
      response.model
    );

    if (mode === "groups" ? insights.recurrences.length === 0 : !insights.summary && insights.recurrences.length === 0) {
      throw new Error("AI reply did not contain any insights.");
    }

    return NextResponse.json(insights);
  } catch (error) {
    console.error("AI insights failed:", error);

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "AI insights failed." },
      { status: 502 }
    );
  }
}
