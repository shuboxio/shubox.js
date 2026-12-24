// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchSignature } from '../../src/shubox/api/signature';
import { NetworkError, SignatureError, TimeoutError } from '../../src/shubox/errors/ShuboxError';
import { fakeNetwork, SIGNATURE } from '../support/network';

import { config } from './config';

describe('fetchSignature', () => {
  let network: ReturnType<typeof fakeNetwork>;
  const file = () => new File(['hi'], 'a b.txt', { type: 'text/plain' });
  const signal = () => new AbortController().signal;
  const fetch = (over = {}, opts = {}) =>
    fetchSignature(config(over), file(), { signal: signal(), ...opts });

  afterEach(() => {
    network?.restore();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('sends the file name, size, type, key and s3Key, and returns the reply', async () => {
    network = fakeNetwork();

    await expect(fetch({ s3Key: 'my/{{filename}}' })).resolves.toEqual(SIGNATURE);
    expect(network.calls[0].url).toBe('https://api.test/signatures');
    expect(network.calls[0].headers).toEqual({ 'X-Shubox-Client': '9.9.9' });
    expect(network.calls[0].fields).toEqual([
      ['file[name]', 'a_b.txt'],
      ['file[size]', '2'],
      ['file[type]', 'text/plain'],
      ['key', 'k'],
      ['s3Key', 'my/{{filename}}'],
    ]);
  });

  it('fails with SignatureError on a 4xx, without retrying', async () => {
    network = fakeNetwork({ signatureStatus: [403] });

    await expect(fetch()).rejects.toBeInstanceOf(SignatureError);
    expect(network.calls).toHaveLength(1);
  });

  it('fails with the message when the reply carries an error', async () => {
    network = fakeNetwork({ signature: { error: 'Referring domain not permitted' } });

    const error = await fetch().catch((e) => e);
    expect(error).toBeInstanceOf(SignatureError);
    expect(error.message).toBe('Referring domain not permitted');
  });

  it('retries a 500', async () => {
    vi.useFakeTimers();
    network = fakeNetwork({ signatureStatus: [500] });
    const onRetry = vi.fn();
    const result = fetch({}, { onRetry });

    await vi.advanceTimersByTimeAsync(1000);

    await expect(result).resolves.toEqual(SIGNATURE);
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onRetry.mock.calls[0][2]).toBeInstanceOf(NetworkError);
  });

  it('fails with NetworkError when fetch cannot connect', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));

    await expect(fetch({ retries: 0 })).rejects.toBeInstanceOf(NetworkError);
  });

  it('fails with TimeoutError when there is no reply in time', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal!.addEventListener('abort', () => reject(init.signal!.reason));
        }),
    );
    const result = expect(fetch({ retries: 0, timeout: 50 })).rejects.toBeInstanceOf(TimeoutError);

    await vi.advanceTimersByTimeAsync(50);
    await result;
  });

  it('rejects with the reason when aborted', async () => {
    network = fakeNetwork();
    const controller = new AbortController();
    controller.abort('stop');

    await expect(fetchSignature(config(), file(), { signal: controller.signal })).rejects.toBe(
      'stop',
    );
    expect(network.calls).toEqual([]);
  });
});
