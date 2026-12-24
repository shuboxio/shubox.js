import type { UploadFile } from '../core/types.js';
import { UploadError } from '../errors/ShuboxError.js';
import { objectToFormData } from '../utils/objectToFormData.js';

import { postToApi, type ApiConfig } from './post.js';
import { withRetry } from './retry.js';
import { apiName } from './signature.js';

/** Tells Shubox that a file reached S3. */
export async function notifyComplete(
  config: ApiConfig,
  file: UploadFile,
  options: { signal: AbortSignal },
): Promise<void> {
  const request = async () => {
    const body = objectToFormData({
      extraParams: config.extraParams,
      file: {
        height: file.height,
        lastModified: file.lastModified,
        // Chrome only, and a Date there, which the encoder sends as nothing.
        lastModifiedDate: (file as { lastModifiedDate?: Date }).lastModifiedDate,
        name: apiName(file),
        s3Path: file.s3,
        s3Url: file.s3url,
        size: file.size,
        type: file.type,
        width: file.width,
      },
      key: config.key,
    });
    const response = await postToApi(config.uploadUrl, body, config, options.signal);

    if (!response.ok) {
      throw new UploadError(
        `Upload complete notification failed: ${response.statusText}`,
        response.status,
      );
    }
  };

  await withRetry(request, { signal: options.signal, retries: config.retries });
}
