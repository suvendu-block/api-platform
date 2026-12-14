export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  jitter?: boolean;
  shouldRetry?: (error: unknown, attempt: number) => boolean;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Exponential backoff delay for a given attempt (1-based), capped at maxDelayMs.
 */
export function backoffDelay(
  attempt: number,
  baseDelayMs: number,
  maxDelayMs: number,
  jitter = true
): number {
  const exponential = baseDelayMs * Math.pow(2, attempt - 1);
  const capped = Math.min(exponential, maxDelayMs);
  if (!jitter) return capped;
  // +/- 25% jitter to avoid thundering herds
  const spread = capped * 0.25;
  return Math.max(0, Math.round(capped - spread + Math.random() * spread * 2));
}

/**
 * Run an async operation with exponential-backoff retries.
 * Re-throws the last error when attempts are exhausted.
 */
export async function withRetry<T>(
  operation: (attempt: number) => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 100;
  const maxDelayMs = options.maxDelayMs ?? 5000;
  const jitter = options.jitter ?? true;

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation(attempt);
    } catch (error) {
      lastError = error;
      if (attempt >= maxAttempts) break;
      if (options.shouldRetry && !options.shouldRetry(error, attempt)) break;
      await sleep(backoffDelay(attempt, baseDelayMs, maxDelayMs, jitter));
    }
  }

  throw lastError;
}
