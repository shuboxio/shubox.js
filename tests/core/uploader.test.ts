// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { OfflineError, ValidationError } from '../../src/shubox/errors/ShuboxError';
import { fakeNetwork, type FakeNetworkOptions } from '../support/network';

import { file, mount } from './harness';

// jsdom cannot decode images, so the size is supplied.
vi.mock('../../src/shubox/files/dimensions', () => ({
  readDimensions: async (value: File) =>
    value.type.startsWith('image/') ? { width: 640, height: 480 } : {},
}));

let network: ReturnType<typeof fakeNetwork>;
const start = (options: FakeNetworkOptions = {}) => (network = fakeNetwork(options));
const online = (value: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value);

afterEach(() => {
  network?.restore();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('one file', () => {
  it('fires added, sending, progress, success and queuecomplete, with the state to match', async () => {
    start();
    const { el, uploader, seen, types } = mount();
    expect(el.dataset.shuboxState).toBe('idle');

    uploader.add(file());
    expect(el.dataset.shuboxState).toBe('uploading');
    await network.settle();

    expect(types()).toEqual(['added', 'sending', 'progress', 'success', 'queuecomplete']);
    expect(el.dataset.shuboxState).toBe('success');
    expect(el.style.getPropertyValue('--shubox-progress')).toBe('1');
    const { file: uploaded } = seen[3].detail;
    expect(uploaded.status).toBe('success');
    expect(uploaded.progress).toBe(1);
    expect(uploaded.s3).toBe('abc/a.txt');
    expect(uploaded.s3url).toBe('https://s3.test/bucket/abc/a.txt');
  });

  it('knows an image’s width and height by the time it is sent', async () => {
    start();
    const { el, uploader } = mount({ acceptedFiles: 'image/*' });
    let size: unknown;
    el.addEventListener('shubox:sending', (event: any) => {
      size = [event.detail.file.width, event.detail.file.height];
    });

    uploader.add(file('a.png', 'x', 'image/png'));
    await network.settle();

    expect(size).toEqual([640, 480]);
    expect(Object.fromEntries(network.of('complete')[0].fields)).toMatchObject({
      'file[width]': '640',
      'file[height]': '480',
    });
  });

  it('lets a sending listener add fields, ahead of the file', async () => {
    start();
    const { el, uploader } = mount();
    el.addEventListener('shubox:sending', (event: any) => event.detail.formData.append('x', '1'));

    uploader.add(file());
    await network.settle();

    expect(
      network
        .of('s3')[0]
        .fields.map(([name]) => name)
        .slice(-2),
    ).toEqual(['x', 'file']);
  });

  it('can be canceled', async () => {
    start({ holdS3: true });
    const { el, uploader, seen, types } = mount();

    uploader.add(file());
    await network.settle();
    seen[0].detail.cancel();
    await network.settle();

    expect(network.xhrs[0].aborted).toBe(true);
    expect(types()).toEqual(['added', 'sending', 'canceled', 'queuecomplete']);
    expect(seen[2].detail.file.status).toBe('canceled');
    expect(el.dataset.shuboxState).toBe('idle');
  });

  it('can be canceled by its added listener, before anything is sent', async () => {
    start();
    const { el, uploader, types } = mount();
    el.addEventListener('shubox:added', (event: any) => event.detail.cancel());

    uploader.add(file());
    await network.settle();

    expect(network.calls).toEqual([]);
    expect(types()).toEqual(['added', 'canceled', 'queuecomplete']);
  });

  it('is still a success when the completion call fails, and says so', async () => {
    vi.useFakeTimers();
    start({ completeStatus: [503, 503, 503, 503] });
    const { el, uploader, types, of } = mount();

    uploader.add(file());
    await vi.advanceTimersByTimeAsync(8000);

    expect(types()).toEqual(['added', 'sending', 'progress', 'success', 'error', 'queuecomplete']);
    expect(of('error')[0].detail.error.code).toBe('NETWORK_ERROR');
    expect(of('error')[0].detail.file.status).toBe('success');
    expect(el.dataset.shuboxState).toBe('success');
  });

  it('retries, saying so, and says when it recovers', async () => {
    vi.useFakeTimers();
    start({ s3Status: [503] });
    const { el, uploader, types, of } = mount();

    uploader.add(file());
    await vi.advanceTimersByTimeAsync(2000);

    expect(types()).toEqual([
      'added',
      'sending',
      'progress',
      'retry:start',
      'retry:attempt',
      'sending',
      'progress',
      'recovered',
      'success',
      'queuecomplete',
    ]);
    expect(of('retry:start')[0].detail.maxRetries).toBe(3);
    expect(of('retry:attempt')[0].detail).toMatchObject({ attempt: 1, delay: 1000, maxRetries: 3 });
    expect(of('recovered')[0].detail.attemptCount).toBe(2);
    expect(el.dataset.shuboxState).toBe('success');
  });

  it('gives up after the retries', async () => {
    vi.useFakeTimers();
    start({ s3Status: [500, 500, 500] });
    const { el, uploader, of } = mount({ retryAttempts: 2 });

    uploader.add(file());
    await vi.advanceTimersByTimeAsync(5000);

    expect(network.of('s3')).toHaveLength(3);
    expect(of('error')[0].detail.error.statusCode).toBe(500);
    expect(of('error')[0].detail.file.status).toBe('error');
    expect(el.dataset.shuboxState).toBe('error');
    expect(el.classList.contains('shubox-error')).toBe(true);
  });

  it('says when a request times out, with the timeout in force', async () => {
    vi.useFakeTimers();
    start({ holdS3: true });
    const { uploader, types, of } = mount({ retryAttempts: 0 });

    uploader.add(file());
    await vi.advanceTimersByTimeAsync(60000);

    expect(types()).toEqual(['added', 'sending', 'timeout', 'error', 'queuecomplete']);
    expect(of('timeout')[0].detail.timeout).toBe(60000);
  });

  it('is not stopped by a listener that throws', async () => {
    start();
    const swallow = (event: Event) => event.preventDefault();
    window.addEventListener('error', swallow);
    const { el, uploader } = mount();
    el.addEventListener('shubox:sending', () => {
      throw new Error('listener bug');
    });

    uploader.add(file());
    await network.settle();

    expect(el.dataset.shuboxState).toBe('success');
    window.removeEventListener('error', swallow);
  });
});

describe('several files', () => {
  it('uploads at most two at a time', async () => {
    start({ holdS3: true });
    const { uploader, of } = mount();

    uploader.add(file('1.txt'));
    uploader.add(file('2.txt'));
    uploader.add(file('3.txt'));
    await network.settle();
    expect(network.xhrs).toHaveLength(2);

    network.xhrs[0].respond(201);
    await network.settle();
    expect(network.xhrs).toHaveLength(3);
    expect(of('queuecomplete')).toHaveLength(0);

    network.xhrs[1].respond(201);
    network.xhrs[2].respond(201);
    await network.settle();
    expect(of('queuecomplete')).toHaveLength(1);
  });

  it('weighs progress by bytes', async () => {
    start({ holdS3: true });
    const { el, uploader } = mount();

    uploader.add(file('small.txt', 'a'.repeat(100)));
    uploader.add(file('large.txt', 'a'.repeat(300)));
    await network.settle();
    network.xhrs[0].progress(1, 1);
    network.xhrs[1].progress(1, 3);

    expect(el.style.getPropertyValue('--shubox-progress')).toBe('0.5');
    expect(el.dataset.shuboxProgress).toBe('50');
  });

  it('applies maxFiles to each batch', async () => {
    start();
    const { uploader, of } = mount({ maxFiles: 1 });

    uploader.add(file('1.txt'), file('2.txt'));
    await network.settle();
    expect(of('success')).toHaveLength(1);
    expect(of('error')[0].detail.error.message).toBe('You can not upload any more files.');

    uploader.add(file('3.txt'));
    await network.settle();
    expect(of('success')).toHaveLength(2);
  });

  it('keeps the error state when the first file of a batch is rejected', async () => {
    start();
    const { el, uploader, types, of } = mount();

    uploader.add(file('a.png', 'x', 'image/png'), file('b.txt'));
    await network.settle();

    expect(of('error')[0].detail.error).toBeInstanceOf(ValidationError);
    expect(of('success')).toHaveLength(1);
    expect(types().filter((type) => type === 'queuecomplete')).toHaveLength(1);
    expect(el.dataset.shuboxState).toBe('error');
  });

  it('completes a batch that was rejected outright', async () => {
    start();
    const { el, uploader, types } = mount();

    uploader.add(file('a.png', 'x', 'image/png'));

    expect(types()).toEqual(['error', 'queuecomplete']);
    expect(el.dataset.shuboxState).toBe('error');
    expect(network.calls).toEqual([]);
  });

  it('completes a batch before a success listener starts the next', async () => {
    start();
    const { el, uploader, types } = mount();
    el.addEventListener('shubox:success', () => uploader.add(file('2.txt')), { once: true });

    uploader.add(file('1.txt'));
    await network.settle();

    expect(types().filter((type) => type === 'queuecomplete')).toHaveLength(2);
    expect(types().indexOf('queuecomplete')).toBeLessThan(types().lastIndexOf('added'));
    expect(el.dataset.shuboxState).toBe('success');
  });

  it('reports a failed completion call before a success listener’s next upload', async () => {
    start({ completeStatus: [400] });
    const { el, uploader, types } = mount();
    el.addEventListener('shubox:success', () => uploader.add(file('2.txt')), { once: true });

    uploader.add(file('1.txt'));
    await network.settle();

    expect(types().filter((type) => !['sending', 'progress'].includes(type))).toEqual([
      'added',
      'success',
      'error',
      'queuecomplete',
      'added',
      'success',
      'queuecomplete',
    ]);
  });

  it('finishes reporting a failure before a listener’s next upload', async () => {
    vi.useFakeTimers();
    start({ holdS3: true });
    const { el, uploader, types } = mount({ retryAttempts: 0 });
    el.addEventListener('shubox:timeout', () => uploader.add(file('2.txt')), { once: true });

    uploader.add(file('1.txt'));
    await vi.advanceTimersByTimeAsync(60000);

    expect(types().slice(0, 6)).toEqual([
      'added',
      'sending',
      'timeout',
      'error',
      'queuecomplete',
      'added',
    ]);
  });

  it('leaves a finished File as it was when refusing to take it again', async () => {
    start();
    const { uploader, of } = mount();
    const again = file() as File & { s3url?: string; status?: string };
    uploader.add(again);
    await network.settle();

    online(false);
    uploader.add(again);

    expect(again.s3url).toBe('https://s3.test/bucket/abc/a.txt');
    expect(again.status).toBe('success');
    expect(of('error')[0].detail.file.status).toBe('error');
    expect(of('error')[0].detail.file.name).toBe(again.name);
  });

  it('keeps a textarea in the order picked when a later file is signed first', async () => {
    vi.useFakeTimers();
    start({ signatureStatus: [503] });
    const { el, uploader } = mount(
      { uploadingTemplate: '[{{name}}]', successTemplate: '<{{name}}>', textBehavior: 'append' },
      '<textarea id="u"></textarea>',
    );

    uploader.add(file('1.txt'), file('2.txt'));
    await vi.advanceTimersByTimeAsync(5000);

    expect((el as HTMLTextAreaElement).value).toBe('<1.txt><2.txt>');
  });

  it('uploads a Blob, naming it like a pasted file', async () => {
    start();
    const { uploader, types } = mount({ acceptedFiles: '.txt,text/plain' });

    uploader.add(new Blob(['hi'], { type: 'text/plain' }) as File);
    await network.settle();

    expect(types()).toContain('success');
    const fields = Object.fromEntries(network.of('signature')[0].fields);
    expect(fields['file[name]']).toMatch(/^paste-\d\d\.\d\d\.\d{4}-/);
  });

  it('copies a File that is already being uploaded', async () => {
    start();
    const { uploader, of } = mount();
    const twice = file();

    uploader.add(twice);
    uploader.add(twice);
    await network.settle();

    const [first, second] = of('success').map((event) => event.detail.file);
    expect(first).toBe(twice);
    expect(second).not.toBe(twice);
    expect(second.name).toBe(twice.name);
    expect(network.of('s3')).toHaveLength(2);
  });
});

describe('offline', () => {
  it('fails running and waiting uploads with OfflineError', async () => {
    start({ holdS3: true });
    const { el, uploader, of } = mount();
    uploader.add(file('1.txt'), file('2.txt'), file('3.txt'));
    await network.settle();

    uploader.setOffline(true);
    await network.settle();

    expect(network.xhrs.map((xhr) => xhr.aborted)).toEqual([true, true]);
    expect(of('error')).toHaveLength(3);
    expect(of('error').every((e) => e.detail.error instanceof OfflineError)).toBe(true);
    expect(of('queuecomplete')).toHaveLength(1);
    expect(el.dataset.shuboxState).toBe('offline');
    expect(el.dataset.shuboxOffline).toBe('true');

    uploader.setOffline(false);
    expect(el.dataset.shuboxState).toBe('error');
    expect(el.hasAttribute('data-shubox-offline')).toBe(false);
  });

  it('reports a file added while offline, without sending anything', async () => {
    start();
    online(false);
    const { uploader, types, of } = mount();

    uploader.add(file());

    expect(types()).toEqual(['error', 'queuecomplete']);
    expect(of('error')[0].detail.error).toBeInstanceOf(OfflineError);
    expect(network.calls).toEqual([]);
  });

  it('refuses a file even before the offline event has arrived', () => {
    start();
    const { uploader, of } = mount();
    online(false);

    uploader.add(file());

    expect(of('error')[0].detail.error).toBeInstanceOf(OfflineError);
    expect(network.calls).toEqual([]);
  });

  it('leaves alone a file that already reached S3', async () => {
    start();
    const { el, uploader, of } = mount();
    el.addEventListener('shubox:progress', () => {}, { once: true });
    let wentOffline = false;
    const fetchNow = fetch;
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      if (url.endsWith('/uploads') && !wentOffline) {
        wentOffline = true;
        uploader.setOffline(true);
      }
      return fetchNow(url, init);
    });

    uploader.add(file());
    await network.settle();

    expect(of('success')).toHaveLength(1);
    expect(of('error')).toHaveLength(0);
  });
});

describe('destroy', () => {
  it('aborts, fires nothing more and cleans the element', async () => {
    start({ holdS3: true });
    const { el, uploader, types } = mount();
    uploader.add(file());
    await network.settle();

    uploader.destroy();
    await network.settle();

    expect(network.xhrs[0].aborted).toBe(true);
    expect(types()).toEqual(['added', 'sending']);
    expect(el.getAttribute('data-shubox-state')).toBeNull();
    expect(el.className).toBe('');
    expect(document.querySelector('input[type=file]')).toBeNull();
  });
});
