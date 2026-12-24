import { NetworkError, TimeoutError, UploadError } from '../errors/ShuboxError.js';

import { isRetryableStatus } from './retry.js';

export interface S3Options {
  /** Gives up after this many milliseconds in which nothing more was sent. */
  timeout: number;
  signal: AbortSignal;
  /** Runs after the signature fields are added and before the file is. */
  beforeSend?: (formData: FormData, xhr: XMLHttpRequest) => void;
  onProgress?: (fraction: number) => void;
}

/**
 * Posts a file to S3 and resolves with its URL. Uses XMLHttpRequest because
 * `fetch` cannot report upload progress.
 */
export function postToS3(
  url: string,
  fields: Record<string, string>,
  file: File,
  options: S3Options,
): Promise<string> {
  const { timeout, signal, beforeSend, onProgress } = options;

  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }

    const xhr = new XMLHttpRequest();
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) form.append(name, value);

    let stalled: ReturnType<typeof setTimeout> | undefined;
    const abort = () => xhr.abort();
    const settle = (finish: () => void) => {
      clearTimeout(stalled);
      signal.removeEventListener('abort', abort);
      finish();
    };
    const fail = (error: unknown) => settle(() => reject(error));

    xhr.open('POST', url);
    const watch = () => {
      clearTimeout(stalled);
      stalled = setTimeout(() => {
        fail(new TimeoutError('Upload timed out.'));
        xhr.abort();
      }, timeout);
    };
    xhr.upload.onprogress = (event) => {
      watch();
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status === 0) {
        fail(new NetworkError('Upload failed due to a network error.'));
      } else if (xhr.status < 200 || xhr.status >= 300) {
        const message = /<Message>(.*?)<\/Message>/.exec(xhr.responseText)?.[1];
        fail(
          new UploadError(
            message ?? `Upload failed with status ${xhr.status}.`,
            xhr.status,
            isRetryableStatus(xhr.status),
          ),
        );
      } else {
        settle(() => resolve(location(xhr.responseText)));
      }
    };
    xhr.onerror = () => fail(new NetworkError('Upload failed due to a network error.'));
    xhr.ontimeout = () => fail(new TimeoutError('Upload timed out.'));
    xhr.onabort = () => fail(signal.reason);

    beforeSend?.(form, xhr);
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }

    form.append('file', file, file.name);
    signal.addEventListener('abort', abort, { once: true });
    xhr.send(form);
    watch();
  });
}

function location(body: string): string {
  const [, url = ''] = /<Location>(.*)<\/Location>/.exec(body) ?? [];

  return url.replace(/%2F/g, '/').replace(/%2B/g, '%20');
}
