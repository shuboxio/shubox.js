import { NetworkError, TimeoutError } from '../errors/ShuboxError.js';
import type { ExtraParams } from '../core/types.js';

export interface ApiConfig {
  signatureUrl: string;
  uploadUrl: string;
  key: string;
  version: string;
  s3Key?: string;
  extraParams: ExtraParams;
  /** Milliseconds for each request. */
  timeout: number;
  /** Tries after the first one. */
  retries: number;
}

/**
 * One POST to the Shubox API. Rate limits and server errors throw, so they can
 * be retried; other statuses are for the caller to judge.
 */
export async function postToApi(
  url: string,
  body: FormData,
  config: ApiConfig,
  signal: AbortSignal,
): Promise<Response> {
  signal.throwIfAborted();

  const timeout = AbortSignal.timeout(config.timeout);
  let response: Response;

  try {
    response = await fetch(url, {
      method: 'post',
      mode: 'cors',
      headers: { 'X-Shubox-Client': config.version },
      body,
      signal: AbortSignal.any([signal, timeout]),
    });
  } catch (error) {
    signal.throwIfAborted();
    if (timeout.aborted) throw new TimeoutError('Request timed out.');
    throw new NetworkError(
      'Upload failed due to network error. Please check your connection and try again.',
      error as Error,
    );
  }

  if (response.status === 429) {
    throw new NetworkError('Rate limit exceeded. Please try again later.');
  }
  if (response.status >= 500) {
    throw new NetworkError('Shubox service is unavailable. Please try again later.');
  }

  return response;
}
