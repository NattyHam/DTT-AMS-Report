
import { GoogleGenAI } from "@google/genai";
import type {
  AIProvider,
  AIRequest,
  AIResponse,
} from "../types";

export class GeminiProvider implements AIProvider {
  async generate(request: AIRequest): Promise<AIResponse> {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not configured.");
    }

    if (!request.prompt?.trim()) {
      throw new Error("AI prompt cannot be empty.");
    }

    const model =
      process.env.GEMINI_MODEL || "gemini-2.5-flash";

    try {
      const ai = new GoogleGenAI({ apiKey });

        const response = await ai.models.generateContent({
        model,
        contents: request.prompt,
        config: {
            ...(request.systemPrompt
            ? { systemInstruction: request.systemPrompt }
            : {}),
            temperature: request.temperature ?? 0,
            ...(request.maxTokens ? { maxOutputTokens: request.maxTokens } : {}),
            ...(request.jsonMode ? { responseMimeType: "application/json" } : {}),
        },
        });

      const content = response.text;

      if (!content?.trim()) {
        throw new Error("Gemini returned an empty response.");
      }

      return {
        content,
        model,
      };
    } catch (error) {
      console.error("Gemini Provider Error:", error);

      throw new Error(
        error instanceof Error
          ? `Gemini API failed: ${error.message}`
          : "Gemini API failed."
      );
    }
  }
}
