/**
 * Retry with backoff for temporary provider errors (rate limit / overloaded),
 * which are common on free tiers.
 *
 * Providers wrap the original error in `new Error("Groq API failed: ...")`,
 * so we match on the message text instead of an HTTP status property.
 */

const RETRYABLE =
  /\b(429|500|502|503)\b|rate.?limit|RESOURCE_EXHAUSTED|UNAVAILABLE|overloaded|high demand|try again/i;

// Daily quota is used up: waiting a few seconds will not help.
const DAILY_QUOTA = /per day|daily|PerDay|\bTPD\b|\bRPD\b/i;

// Groq: "Please try again in 7.5s" / "in 1m2.3s" / "in 450ms"
const TRY_AGAIN = /try again in (?:(\d+)m)?(\d+(?:\.\d+)?)(ms|s)/i;

interface RetryOptions {
  retries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

function suggestedDelay(message: string): number | null {
  const match = message.match(TRY_AGAIN);
  if (!match) return null;

  const minutes = Number(match[1] ?? 0);
  const value = Number(match[2]);
  const ms = match[3].toLowerCase() === "ms" ? value : value * 1000;

  return minutes * 60_000 + ms + 250;
}

export async function withRetry<T>(
  task: () => Promise<T>,
  { retries = 4, baseDelayMs = 2000, maxDelayMs = 60_000 }: RetryOptions = {}
): Promise<T> {
  let attempt = 0;

  for (;;) {
    try {
      return await task();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : String(error);

      const retryable =
        RETRYABLE.test(message) && !DAILY_QUOTA.test(message);

      if (!retryable || attempt >= retries) {
        throw error;
      }

      const delay = Math.min(
        maxDelayMs,
        suggestedDelay(message) ??
          baseDelayMs * 2 ** attempt + Math.random() * 500
      );

      attempt += 1;
      await sleep(delay);
    }
  }
}
