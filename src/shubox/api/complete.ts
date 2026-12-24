import type { UploadFile } from '../core/types';
import { UploadError } from '../errors/ShuboxError';
import { objectToFormData } from '../utils/objectToFormData';

import { postToApi, type ApiConfig } from './post';
import { withRetry } from './retry';
import { apiName } from './signature';

/** Tells Shubox that a file reached S3. */
export async function notifyComplete(
  config: ApiConfig,
  file: UploadFile,
  options: { signal: AbortSignal },
): Promise<void> {
  const request = async () => {
    const body = objectToFormData({
      bucket: 'localhost-4100',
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
