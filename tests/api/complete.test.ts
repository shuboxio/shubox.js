// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { notifyComplete } from '../../src/shubox/api/complete';
import { fetchSignature } from '../../src/shubox/api/signature';
import type { UploadFile } from '../../src/shubox/core/types';
import { ShuboxError } from '../../src/shubox/errors/ShuboxError';
import { fakeNetwork } from '../support/network';

import { config } from './config';

describe('notifyComplete', () => {
  let network: ReturnType<typeof fakeNetwork>;
  const signal = () => new AbortController().signal;
  const uploaded = (name = 'a b.png') =>
    Object.assign(new File(['hi'], name, { type: 'image/png', lastModified: 1700000000000 }), {
      s3: 'abc/a.png',
      s3url: 'https://s3.test/abc/a.png',
      width: 640,
      height: 480,
      status: 'uploading' as const,
      progress: 1,
    }) as UploadFile;

  afterEach(() => {
    network.restore();
    vi.useRealTimers();
  });

  it('sends the upload, and nothing about transforms', async () => {
    network = fakeNetwork();

    await notifyComplete(config({ extraParams: { userId: 7 } }), uploaded(), { signal: signal() });

    const [{ url, fields }] = network.calls;
    expect(url).toBe('https://api.test/uploads');
    expect(
      fields.map(([name]) => name).filter((name) => name !== 'file[lastModifiedDate]'),
    ).toEqual([
      'bucket',
      'extraParams[userId]',
      'file[height]',
      'file[lastModified]',
      'file[name]',
      'file[s3Path]',
      'file[s3Url]',
      'file[size]',
      'file[type]',
      'file[width]',
      'key',
    ]);
    expect(Object.fromEntries(fields)).toMatchObject({
      bucket: 'localhost-4100',
      'file[height]': '480',
      'file[width]': '640',
      'file[name]': 'a_b.png',
      'file[s3Path]': 'abc/a.png',
      'file[s3Url]': 'https://s3.test/abc/a.png',
    });
  });

  it('fails with a ShuboxError after the retries', async () => {
    vi.useFakeTimers();
    network = fakeNetwork({ completeStatus: [503, 503, 503, 503] });
    const result = expect(
      notifyComplete(config(), uploaded(), { signal: signal() }),
    ).rejects.toBeInstanceOf(ShuboxError);

    await vi.advanceTimersByTimeAsync(7000);
    await result;

    expect(network.calls).toHaveLength(4);
  });

  it('names a nameless file the same way in both calls, leaving the File alone', async () => {
    network = fakeNetwork();
    const file = uploaded('');

    await fetchSignature(config(), file, { signal: signal() });
    await notifyComplete(config(), file, { signal: signal() });

    const names = network.calls.map((call) => Object.fromEntries(call.fields)['file[name]']);
    expect(names[0]).toMatch(/^paste-.*\.jpg$/);
    expect(names[1]).toBe(names[0]);
    expect(file.name).toBe('');
  });
});
