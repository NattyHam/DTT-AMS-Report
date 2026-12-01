export interface AIRequest {
  prompt: string;
  systemPrompt?: string;
  /** Ask the provider for JSON-only output when it supports it. */
  jsonMode?: boolean;
  temperature?: number;
  /** Upper bound for the reply length. */
  maxTokens?: number;
}

export interface AIResponse {
  content: string;
  model: string;
}

export interface AIProvider {
  generate(request: AIRequest): Promise<AIResponse>;
}
