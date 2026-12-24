import { NetworkError, ShuboxError, TimeoutError, UploadError } from '../errors/ShuboxError.js';

export function isRetryableStatus(status: number | undefined): boolean {
  return status !== undefined && (status === 429 || status >= 500);
}

export function isRetryable(error: ShuboxError): boolean {
  if (error instanceof NetworkError || error instanceof TimeoutError) return true;

  return error instanceof UploadError && isRetryableStatus(error.statusCode);
}

export interface RetryOptions {
  /** Tries after the first one. */
  retries: number;
  signal: AbortSignal;
  /** Called before waiting to try again. */
  onRetry?: (attempt: number, delayMs: number, error: ShuboxError) => void;
}

/**
 * Runs `run`, trying again with exponential backoff (1s, 2s, 4s...) on errors
 * worth retrying. Aborting the signal rejects with its reason.
 */
export async function withRetry<T>(run: () => Promise<T>, options: RetryOptions): Promise<T> {
  const { retries, signal, onRetry } = options;

  for (let attempt = 1; ; attempt++) {
    signal.throwIfAborted();

    try {
      return await run();
    } catch (error) {
      signal.throwIfAborted();

      const retry = error instanceof ShuboxError && isRetryable(error) && attempt <= retries;
      if (!retry) throw error;

      const delayMs = 2 ** (attempt - 1) * 1000;
      onRetry?.(attempt, delayMs, error);
      await wait(delayMs, signal);
    }
  }
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }

    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    signal.addEventListener('abort', onAbort, { once: true });
  });
}
