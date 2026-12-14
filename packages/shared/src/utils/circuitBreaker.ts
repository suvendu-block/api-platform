export type CircuitState = "closed" | "open" | "half-open";

export interface CircuitBreakerOptions {
  failureThreshold?: number;
  resetTimeoutMs?: number;
}

export class CircuitOpenError extends Error {
  constructor(key: string) {
    super(`Circuit breaker is open for ${key}`);
    this.name = "CircuitOpenError";
  }
}

/**
 * Per-key circuit breaker.
 * - closed: requests pass; failures counted
 * - open: requests fail fast until resetTimeoutMs elapses
 * - half-open: a trial request is allowed; success closes, failure re-opens
 */
export class CircuitBreaker {
  private state: CircuitState = "closed";
  private failureCount = 0;
  private openedAt = 0;
  private halfOpenTrialInFlight = false;

  constructor(
    private readonly key: string,
    private readonly failureThreshold = 3,
    private readonly resetTimeoutMs = 30_000
  ) {}

  getState(): CircuitState {
    if (this.state === "open" && Date.now() - this.openedAt >= this.resetTimeoutMs) {
      return "half-open";
    }
    return this.state;
  }

  async execute<T>(operation: () => Promise<T>): Promise<T> {
    const state = this.getState();

    if (state === "open") {
      throw new CircuitOpenError(this.key);
    }

    if (state === "half-open") {
      if (this.halfOpenTrialInFlight) {
        throw new CircuitOpenError(this.key);
      }
      this.halfOpenTrialInFlight = true;
      try {
        const result = await operation();
        this.state = "closed";
        this.failureCount = 0;
        return result;
      } catch (error) {
        this.state = "open";
        this.openedAt = Date.now();
        throw error;
      } finally {
        this.halfOpenTrialInFlight = false;
      }
    }

    try {
      const result = await operation();
      this.failureCount = 0;
      return result;
    } catch (error) {
      this.failureCount++;
      if (this.failureCount >= this.failureThreshold) {
        this.state = "open";
        this.openedAt = Date.now();
      }
      throw error;
    }
  }
}

const breakers = new Map<string, CircuitBreaker>();

/**
 * Get (or create) the shared circuit breaker for a key
 * (typically an upstream origin/host). Options apply on first creation.
 */
export function getCircuitBreaker(
  key: string,
  options: CircuitBreakerOptions = {}
): CircuitBreaker {
  let breaker = breakers.get(key);
  if (!breaker) {
    breaker = new CircuitBreaker(
      key,
      options.failureThreshold ?? 3,
      options.resetTimeoutMs ?? 30_000
    );
    breakers.set(key, breaker);
  }
  return breaker;
}

export function resetCircuitBreakers(): void {
  breakers.clear();
}

export interface CircuitBreakerSnapshot {
  key: string;
  state: CircuitState;
  failureCount: number;
}

export function listCircuitBreakers(): CircuitBreakerSnapshot[] {
  return Array.from(breakers.entries()).map(([key, breaker]) => ({
    key,
    state: breaker.getState(),
    failureCount: (breaker as unknown as { failureCount: number }).failureCount,
  }));
}
