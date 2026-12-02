import { NextResponse } from "next/server";

import { getAIProvider } from "@/lib/ai/ai-provider-factory";
import { parseAIJson } from "@/lib/ai/json";
import { withRetry } from "@/lib/ai/retry";
import {
  CONTENT_CHECK_BATCH_SIZE,
  type ContentCheckItem,
} from "@/modules/ai/content-check";
import {
  CONTENT_CHECK_SYSTEM_PROMPT,
  buildContentCheckPrompt,
  parseContentCheckReply,
} from "@/modules/ai/content-check-prompt";

const MAX_TEXT = 1500;

function readItems(body: unknown): ContentCheckItem[] | null {
  const items = (body as { items?: unknown })?.items;
  if (!Array.isArray(items) || items.length === 0) return null;
  if (items.length > CONTENT_CHECK_BATCH_SIZE * 2) return null;

  const text = (v: unknown) => (typeof v === "string" ? v.slice(0, MAX_TEXT) : "");

  return items.map((raw) => {
    const item = raw as Record<string, unknown>;
    return {
      id: text(item.id),
      description: text(item.description),
      defectType: text(item.defectType),
      severity: text(item.severity),
      status: text(item.status),
      immediate: text(item.immediate),
      longTerm: text(item.longTerm),
    };
  });
}

/** Checks one batch of rows. The client sends batches one by one and shows progress. */
export async function POST(request: Request) {
  const items = readItems(await request.json().catch(() => null));

  if (!items) {
    return NextResponse.json(
      { error: `Send 1-${CONTENT_CHECK_BATCH_SIZE * 2} items.` },
      { status: 400 }
    );
  }

  try {
    const provider = getAIProvider();

    const response = await withRetry(() =>
      provider.generate({
        systemPrompt: CONTENT_CHECK_SYSTEM_PROMPT,
        prompt: buildContentCheckPrompt(items),
        jsonMode: true,
        temperature: 0,
        // Generous: reasoning models spend part of this budget before answering.
        maxTokens: 1500 + items.length * 450,
      })
    );

    const results = parseContentCheckReply(parseAIJson(response.content), items);

    return NextResponse.json({ results, model: response.model });
  } catch (error) {
    console.error("AI content check failed:", error);

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "AI content check failed." },
      { status: 502 }
    );
  }
}
