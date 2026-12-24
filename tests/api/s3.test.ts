// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { postToS3 } from '../../src/shubox/api/s3';
import { NetworkError, TimeoutError, UploadError } from '../../src/shubox/errors/ShuboxError';
import { fakeNetwork, S3_URL, SIGNATURE } from '../support/network';

describe('postToS3', () => {
  let network: ReturnType<typeof fakeNetwork>;
  let controller: AbortController;
  const file = () => new File(['hi'], 'a.txt', { type: 'text/plain' });

  const post = (over: Partial<Parameters<typeof postToS3>[3]> = {}) =>
    postToS3('https://s3.test/bucket', SIGNATURE, file(), {
      timeout: 1234,
      signal: controller.signal,
      ...over,
    });

  beforeEach(() => {
    network = fakeNetwork({ holdS3: true });
    controller = new AbortController();
  });

  afterEach(() => network.restore());

  it('resolves with the URL from the reply', async () => {
    const result = post();
    network.xhrs[0].respond(201);

    await expect(result).resolves.toBe(S3_URL);
  });

  it('keeps going for as long as the file keeps moving', async () => {
    vi.useFakeTimers();
    const result = post();

    for (let sent = 1; sent <= 5; sent++) {
      await vi.advanceTimersByTimeAsync(1000);
      network.xhrs[0].progress(sent, 10);
    }
    network.xhrs[0].respond(201);

    await expect(result).resolves.toBe(S3_URL);
    expect(network.xhrs[0].aborted).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });

  it('lets beforeSend add fields ahead of the file', async () => {
    const result = post({ beforeSend: (form) => form.append('extra', '1') });
    network.xhrs[0].respond(201);
    await result;

    expect(network.of('s3')[0].fields.map(([name]) => name)).toEqual([
      'aws_endpoint',
      'key',
      'policy',
      'extra',
      'file',
    ]);
  });

  it('reports progress as a fraction', async () => {
    const onProgress = vi.fn();
    const result = post({ onProgress });
    network.xhrs[0].progress(5, 10);
    network.xhrs[0].respond(201);
    await result;

    expect(onProgress).toHaveBeenCalledWith(0.5);
  });

  it('fails with the status and the S3 message', async () => {
    const result = post();
    network.xhrs[0].respond(403, '<Error><Code>AccessDenied</Code><Message>No</Message></Error>');

    const error = await result.catch((e) => e);
    expect(error).toBeInstanceOf(UploadError);
    expect(error.statusCode).toBe(403);
    expect(error.message).toBe('No');
  });

  it('fails with NetworkError when the request never reaches S3', async () => {
    const result = post();
    network.xhrs[0].fail();

    await expect(result).rejects.toBeInstanceOf(NetworkError);
  });

  it('fails with NetworkError on status 0', async () => {
    const result = post();
    network.xhrs[0].respond(0, '');

    await expect(result).rejects.toBeInstanceOf(NetworkError);
  });

  it('fails with TimeoutError when nothing moves for the timeout', async () => {
    vi.useFakeTimers();
    const result = expect(post()).rejects.toBeInstanceOf(TimeoutError);

    await vi.advanceTimersByTimeAsync(1234);
    await result;

    expect(network.xhrs[0].aborted).toBe(true);
    vi.useRealTimers();
  });

  it('aborts the request and rejects with the reason', async () => {
    const result = post();
    controller.abort('stop');

    await expect(result).rejects.toBe('stop');
    expect(network.xhrs[0].aborted).toBe(true);
  });

  it('does not send if beforeSend aborts', async () => {
    const result = post({ beforeSend: () => controller.abort('stop') });

    await expect(result).rejects.toBe('stop');
    expect(network.of('s3')).toEqual([]);
  });
});
