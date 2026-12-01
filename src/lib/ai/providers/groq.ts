
import Groq from "groq-sdk";

import type {
  AIProvider,
  AIRequest,
  AIResponse,
} from "../types";

export class GroqProvider implements AIProvider {
  async generate(request: AIRequest): Promise<AIResponse> {
    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
      throw new Error("GROQ_API_KEY is not configured.");
    }

    if (!request.prompt?.trim()) {
      throw new Error("AI prompt cannot be empty.");
    }

    const model =
      process.env.GROQ_MODEL || "openai/gpt-oss-120b";

    try {
      const groq = new Groq({ apiKey });

      const messages: Groq.Chat.Completions.ChatCompletionMessageParam[] =
        [];

      if (request.systemPrompt?.trim()) {
        messages.push({
          role: "system",
          content: request.systemPrompt,
        });
      }

      messages.push({
        role: "user",
        content: request.prompt,
      });

      // Reasoning models (gpt-oss) think before answering; keep that short to save tokens.
      const isReasoningModel = /gpt-oss/i.test(model);

      const response = await groq.chat.completions.create({
        model,
        messages,
        temperature: request.temperature ?? 0,
        ...(request.maxTokens ? { max_completion_tokens: request.maxTokens } : {}),
        ...(isReasoningModel ? { reasoning_effort: "low" as const } : {}),
        ...(request.jsonMode
          ? { response_format: { type: "json_object" as const } }
          : {}),
      });

      const content = response.choices[0]?.message?.content;

      if (typeof content !== "string" || !content.trim()) {
        throw new Error("Groq returned an empty response.");
      }

      return {
        content,
        model,
      };
    } catch (error) {
      console.error("Groq Provider Error:", error);

      throw new Error(
        error instanceof Error
          ? `Groq API failed: ${error.message}`
          : "Groq API failed."
      );
    }
  }
}
