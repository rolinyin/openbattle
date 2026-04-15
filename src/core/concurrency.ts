/**
 * Error thrown when circuit breaker is in OPEN state
 */
export class CircuitBreakerOpenError extends Error {
  constructor(message: string = 'Circuit breaker is OPEN. Service unavailable.') {
    super(message);
    this.name = 'CircuitBreakerOpenError';
  }
}

/**
 * Circuit breaker states
 */
enum CircuitBreakerState {
  CLOSED = 'CLOSED',
  OPEN = 'OPEN',
  HALF_OPEN = 'HALF_OPEN'
}

/**
 * Circuit breaker options
 */
interface CircuitBreakerOptions {
  failureThreshold: number;
  timeout: number;
  resetTimeout: number;
}

/**
 * Circuit breaker implementation for cascading failure prevention
 */
export class CircuitBreaker {
  private state: CircuitBreakerState = CircuitBreakerState.CLOSED;
  private failureCount: number = 0;
  private lastFailureTime: number = 0;
  private successCount: number = 0;
  private readonly options: CircuitBreakerOptions;

  constructor(options: Partial<CircuitBreakerOptions> = {}) {
    this.options = {
      failureThreshold: options.failureThreshold ?? 5,
      timeout: options.timeout ?? 60000,
      resetTimeout: options.resetTimeout ?? 30000
    };
  }

  /**
   * Execute a function with circuit breaker protection
   * @param fn - Async function to execute
   * @returns Promise with function result
   * @throws CircuitBreakerOpenError when circuit is OPEN
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === CircuitBreakerState.OPEN) {
      if (Date.now() - this.lastFailureTime >= this.options.resetTimeout) {
        this.state = CircuitBreakerState.HALF_OPEN;
        this.successCount = 0;
      } else {
        throw new CircuitBreakerOpenError();
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private onSuccess(): void {
    this.failureCount = 0;

    if (this.state === CircuitBreakerState.HALF_OPEN) {
      this.successCount++;
      if (this.successCount >= 2) {
        this.state = CircuitBreakerState.CLOSED;
        this.successCount = 0;
      }
    }
  }

  private onFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.failureCount >= this.options.failureThreshold) {
      this.state = CircuitBreakerState.OPEN;
    }
  }

  getState(): CircuitBreakerState {
    return this.state;
  }
}

/**
 * Retry options
 */
interface RetryOptions {
  maxAttempts: number;
  baseDelay: number;
  retryableErrors: number[];
}

/**
 * Retry an async function with exponential backoff and jitter
 * @param fn - Async function to retry
 * @param options - Retry configuration options
 * @returns Promise with function result
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: Partial<RetryOptions> = {}
): Promise<T> {
  const opts: RetryOptions = {
    maxAttempts: options.maxAttempts ?? 5,
    baseDelay: options.baseDelay ?? 1000,
    retryableErrors: options.retryableErrors ?? [408, 429, 503, 504]
  };

  let lastError: unknown;

  for (let attempt = 0; attempt < opts.maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      
      if (attempt < opts.maxAttempts - 1 && isRetryableError(error, opts.retryableErrors)) {
        const delay = calculateBackoffDelay(opts.baseDelay, attempt);
        await sleep(delay);
      }
    }
  }

  throw lastError;
}

function isRetryableError(error: unknown, retryableErrors: number[]): boolean {
  if (error instanceof Error) {
    const apiError = error as Error & { code?: number; retryable?: boolean };
    if (typeof apiError.code === 'number' && retryableErrors.includes(apiError.code)) {
      return true;
    }
    if (typeof apiError.retryable === 'boolean' && apiError.retryable) {
      return true;
    }
  }
  return false;
}

function calculateBackoffDelay(baseDelay: number, attempt: number): number {
  const exponentialDelay = baseDelay * Math.pow(2, attempt);
  const jitter = exponentialDelay * (0.5 + Math.random() * 0.5);
  return jitter;
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Result from concurrent execution
 */
export interface ConcurrentResult<T> {
  status: 'fulfilled' | 'rejected';
  value?: T;
  error?: unknown;
  index: number;
}

/**
 * Concurrency manager with rate limiting and Promise.allSettled
 */
export class ConcurrencyManager {
  private readonly maxConcurrency: number;
  private activeRequests: number = 0;
  private readonly requestQueue: Array<() => void> = [];

  constructor(maxConcurrency: number = 5) {
    this.maxConcurrency = maxConcurrency;
  }

  /**
   * Execute multiple async functions concurrently with rate limiting
   * @param tasks - Array of async functions to execute
   * @param circuitBreaker - Optional circuit breaker instance
   * @param retryOptions - Optional retry configuration
   * @returns Promise with array of results
   */
  async executeAll<T>(
    tasks: Array<() => Promise<T>>,
    circuitBreaker?: CircuitBreaker,
    retryOptions?: Partial<RetryOptions>
  ): Promise<ConcurrentResult<T>[]> {
    const wrappedTasks = tasks.map((task, index) => async () => {
      try {
        let result: T;

        if (circuitBreaker) {
          result = await circuitBreaker.execute(() => 
            retryWithBackoff(task, retryOptions)
          );
        } else {
          result = await retryWithBackoff(task, retryOptions);
        }

        return {
          status: 'fulfilled' as const,
          value: result,
          index
        };
      } catch (error) {
        return {
          status: 'rejected' as const,
          error,
          index
        };
      }
    });

    return this.executeWithRateLimiting(wrappedTasks);
  }

  private async executeWithRateLimiting<T>(
    tasks: Array<() => Promise<ConcurrentResult<T>>>
  ): Promise<ConcurrentResult<T>[]> {
    const results = new Array<ConcurrentResult<T>>(tasks.length);
    const promises: Promise<void>[] = [];

    const executeNext = async (index: number): Promise<void> => {
      await this.acquireSlot();
      try {
        results[index] = await tasks[index]();
      } finally {
        this.releaseSlot();
      }
    };

    for (let i = 0; i < tasks.length; i++) {
      if (this.activeRequests < this.maxConcurrency) {
        promises.push(executeNext(i));
      } else {
        await new Promise<void>(resolve => {
          this.requestQueue.push(resolve);
        });
        promises.push(executeNext(i));
      }
    }

    await Promise.all(promises);
    return results;
  }

  private async acquireSlot(): Promise<void> {
    while (this.activeRequests >= this.maxConcurrency) {
      await new Promise<void>(resolve => {
        this.requestQueue.push(resolve);
      });
    }
    this.activeRequests++;
  }

  private releaseSlot(): void {
    this.activeRequests--;
    if (this.requestQueue.length > 0) {
      const nextResolve = this.requestQueue.shift();
      if (nextResolve) {
        nextResolve();
      }
    }
  }

  getActiveRequests(): number {
    return this.activeRequests;
  }
}
