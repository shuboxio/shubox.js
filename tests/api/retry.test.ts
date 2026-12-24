import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { isRetryable, withRetry } from '../../src/shubox/api/retry';
import {
  NetworkError,
  OfflineError,
  TimeoutError,
  UploadError,
  ValidationError,
} from '../../src/shubox/errors/ShuboxError';

describe('isRetryable', () => {
  it('retries network failures, timeouts, 429 and 5xx', () => {
    expect(isRetryable(new NetworkError('x'))).toBe(true);
    expect(isRetryable(new TimeoutError())).toBe(true);
    expect(isRetryable(new UploadError('x', 429))).toBe(true);
    expect(isRetryable(new UploadError('x', 500))).toBe(true);
  });

  it('does not retry other 4xx, offline or rejected files', () => {
    expect(isRetryable(new UploadError('x', 403))).toBe(false);
    expect(isRetryable(new OfflineError())).toBe(false);
    expect(isRetryable(new ValidationError('x'))).toBe(false);
  });
});

describe('withRetry', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const failing = (error: Error) => vi.fn(() => Promise.reject(error));
  const signal = () => new AbortController().signal;

  it('makes one try plus the retries, waiting 1s, 2s, 4s', async () => {
    const run = failing(new UploadError('down', 503));
    const delays: number[] = [];
    const attempts: number[] = [];
    const result = withRetry(run, {
      retries: 3,
      signal: signal(),
      onRetry: (attempt, delay) => {
        attempts.push(attempt);
        delays.push(delay);
      },
    });
    const rejected = expect(result).rejects.toThrow('down');

    await vi.advanceTimersByTimeAsync(7000);
    await rejected;

    expect(run).toHaveBeenCalledTimes(4);
    expect(attempts).toEqual([1, 2, 3]);
    expect(delays).toEqual([1000, 2000, 4000]);
  });

  it('returns the first success', async () => {
    const run = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new NetworkError('x'))
      .mockResolvedValue('ok');
    const result = withRetry(run, { retries: 3, signal: signal() });

    await vi.advanceTimersByTimeAsync(1000);

    await expect(result).resolves.toBe('ok');
    expect(run).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['a 403', new UploadError('no', 403)],
    ['being offline', new OfflineError()],
    ['a bug', new TypeError('oops')],
  ])('gives up at once on %s', async (_name, error) => {
    const run = failing(error);

    await expect(withRetry(run, { retries: 3, signal: signal() })).rejects.toBe(error);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('stops waiting when aborted, with the reason given', async () => {
    const run = failing(new NetworkError('x'));
    const controller = new AbortController();
    const result = withRetry(run, { retries: 3, signal: controller.signal });
    const rejected = expect(result).rejects.toBe('stop');

    await vi.advanceTimersByTimeAsync(500);
    controller.abort('stop');
    await rejected;

    expect(vi.getTimerCount()).toBe(0);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('does not wait at all if onRetry aborts', async () => {
    const controller = new AbortController();
    const result = withRetry(failing(new NetworkError('x')), {
      retries: 3,
      signal: controller.signal,
      onRetry: () => controller.abort('stop'),
    });

    await expect(result).rejects.toBe('stop');
    expect(vi.getTimerCount()).toBe(0);
  });
});
