import type { AIProvider } from "./types";

import { OllamaProvider } from "./providers/ollama";
import { MockAIProvider } from "./providers/mock";
import { GeminiProvider } from "./providers/gemini";
import { GroqProvider } from "./providers/groq";

export type AIProviderName = "groq" | "gemini" | "ollama" | "mock";

const PROVIDERS: Record<AIProviderName, () => AIProvider> = {
  groq: () => new GroqProvider(),
  gemini: () => new GeminiProvider(),
  ollama: () => new OllamaProvider(),
  mock: () => new MockAIProvider(),
};

/**
 * Provider used by every AI route.
 * Set AI_PROVIDER in .env.local (groq | gemini | ollama | mock). Defaults to groq.
 */
export function getAIProvider(): AIProvider {
  const name = (process.env.AI_PROVIDER || "groq")
    .trim()
    .toLowerCase() as AIProviderName;

  const create = PROVIDERS[name];

  if (!create) {
    throw new Error(
      `Unsupported AI_PROVIDER "${name}". Use one of: ${Object.keys(PROVIDERS).join(", ")}.`
    );
  }

  return create();
}
