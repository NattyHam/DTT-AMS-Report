/**
 * Parse a model reply that should be JSON.
 * Accepts plain JSON, JSON in ``` fences, or JSON surrounded by extra text.
 */
export function parseAIJson(content: string): unknown {
  const text = content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");

    if (start === -1 || end <= start) {
      throw new Error("AI response does not contain a JSON object.");
    }

    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch {
      throw new Error("AI returned malformed JSON.");
    }
  }
}

/** Small helpers for reading untrusted model output safely. */
export const asString = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value.trim() : fallback;

export const asStringOrNull = (value: unknown): string | null => {
  const text = asString(value);
  return text && !/^(null|none|n\/a|-)$/i.test(text) ? text : null;
};

export function asEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T
): T {
  const text = asString(value).toLowerCase();
  return (allowed as readonly string[]).includes(text) ? (text as T) : fallback;
}

export const asArray = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];

export const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
