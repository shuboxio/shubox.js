import type { SignatureResponse } from '../core/types.js';
import { SignatureError } from '../errors/ShuboxError.js';
import { filenameFromFile } from '../utils/filenameFromFile.js';
import { objectToFormData } from '../utils/objectToFormData.js';

import { postToApi, type ApiConfig } from './post.js';
import { withRetry, type RetryOptions } from './retry.js';

/**
 * The name Shubox knows the file by. A nameless (pasted) file is named after
 * its own timestamp, so every request agrees and the File is left alone.
 */
export function apiName(file: File): string {
  return filenameFromFile({ name: file.name }, new Date(file.lastModified));
}

/** Asks Shubox for the signed fields that let the browser post a file to S3. */
export function fetchSignature(
  config: ApiConfig,
  file: File,
  options: Pick<RetryOptions, 'signal' | 'onRetry'>,
): Promise<SignatureResponse> {
  const request = async () => {
    const body = objectToFormData({
      file: { name: apiName(file), size: file.size, type: file.type },
      key: config.key,
      // Sent as the text "undefined" when unset, as 2.x did.
      s3Key: config.s3Key || undefined,
    });
    const response = await postToApi(config.signatureUrl, body, config, options.signal);

    if (!response.ok) {
      throw new SignatureError(`HTTP ${response.status}: ${response.statusText}`);
    }

    const signature: SignatureResponse | null = await response.json().catch(() => null);
    options.signal.throwIfAborted();

    if (signature?.error) throw new SignatureError(signature.error);
    if (!signature?.aws_endpoint) throw new SignatureError('Invalid reply from Shubox.');

    return signature;
  };

  return withRetry(request, { ...options, retries: config.retries });
}
