
import type {
  AIProvider,
  AIRequest,
  AIResponse,
} from "../types";

interface OllamaChatResponse {
  model: string;
  message: {
    content: string;
  };
}

function isOllamaChatResponse(
  data: unknown
): data is OllamaChatResponse {
  if (typeof data !== "object" || data === null) {
    return false;
  }

  const response = data as Record<string, unknown>;

  if (
    typeof response.model !== "string" ||
    typeof response.message !== "object" ||
    response.message === null
  ) {
    return false;
  }

  const message = response.message as Record<string, unknown>;

  return typeof message.content === "string";
}

export class OllamaProvider implements AIProvider {
  private readonly baseUrl =
    (process.env.OLLAMA_BASE_URL || "http://localhost:11434")
      .replace(/\/+$/, "");

  private readonly model =
    process.env.OLLAMA_MODEL || "qwen2.5:3b";

  async generate(request: AIRequest): Promise<AIResponse> {
    if (!request || typeof request.prompt !== "string") {
      throw new Error("Invalid AI request: prompt must be a string.");
    }

    if (!request.prompt.trim()) {
      throw new Error("AI prompt cannot be empty.");
    }

    const messages = [
      ...(request.systemPrompt?.trim()
        ? [
            {
              role: "system",
              content: request.systemPrompt,
            },
          ]
        : []),
      {
        role: "user",
        content: request.prompt,
      },
    ];

    let response: Response;

    try {
      response = await fetch(`${this.baseUrl}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: this.model,
          messages,
          stream: false,
          ...(request.jsonMode ? { format: "json" } : {}),
          options: { temperature: request.temperature ?? 0 },
        }),
      });
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : "Unknown network error.";

      throw new Error(
        `Unable to connect to Ollama at ${this.baseUrl}. ` +
        `Make sure Ollama is running. Details: ${detail}`
      );
    }

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");

      throw new Error(
        `Ollama request failed (${response.status} ${response.statusText}). ` +
        `${errorText || "No additional error details."}`
      );
    }

    let data: unknown;

    try {
      data = await response.json();
    } catch {
      throw new Error("Ollama returned an invalid JSON response.");
    }

    if (!isOllamaChatResponse(data)) {
      throw new Error(
        "Invalid response format received from Ollama."
      );
    }

    return {
      content: data.message.content,
      model: data.model,
    };
  }
}
