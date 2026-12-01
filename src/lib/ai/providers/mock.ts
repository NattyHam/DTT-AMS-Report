
import type {
  AIProvider,
  AIRequest,
  AIResponse,
} from "../types";

export class MockAIProvider implements AIProvider {
  async generate(
    request: AIRequest
  ): Promise<AIResponse> {
    if (
      !request.prompt ||
      !request.prompt.trim()
    ) {
      throw new Error("Prompt cannot be empty.");
    }

    const content = JSON.stringify({
      message: "Mock AI response",
      received: true,
      promptLength: request.prompt.length,
      systemPromptLength:
        request.systemPrompt?.length ?? 0,
    });

    return {
      content,
      model: "mock-provider",
    };
  }
}
