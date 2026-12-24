// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Shubox from '../../src/shubox';
import { fakeNetwork } from '../support/network';

describe('Shubox', () => {
  let network: ReturnType<typeof fakeNetwork>;
  const made: Shubox[] = [];
  const create = (...args: ConstructorParameters<typeof Shubox>) => {
    const shubox = new Shubox(...args);
    made.push(shubox);
    return shubox;
  };
  const el = (id: string) => document.getElementById(id) as HTMLElement;
  const file = () => new File(['hi'], 'a.txt', { type: 'text/plain' });
  const options = { key: 'k', acceptedFiles: 'text/plain' };

  beforeEach(() => {
    network = fakeNetwork();
    document.body.innerHTML =
      '<div id="a" class="upload"></div><textarea id="b" class="upload">kept</textarea>';
  });

  afterEach(() => {
    made.splice(0).forEach((shubox) => shubox.destroy());
    network.restore();
    vi.restoreAllMocks();
  });

  it('gives each matched element its own uploader, and uploads to the first', async () => {
    const shubox = create('.upload', options);

    shubox.upload(file());
    await network.settle();

    expect(el('a').dataset.shuboxState).toBe('success');
    expect(el('b').dataset.shuboxState).toBe('idle');
    expect((el('b') as HTMLTextAreaElement).value).toBe('kept');
    expect(document.querySelectorAll('input[type=file]')).toHaveLength(2);
  });

  it('refuses to attach to an element twice, attaching nothing', () => {
    create('#b', options);

    expect(() => create('.upload', options)).toThrow('Shubox already attached.');
    expect(el('a').dataset.shuboxState).toBeUndefined();
    expect(document.querySelectorAll('input[type=file]')).toHaveLength(1);
  });

  it('says so when upload() has no element to go to', () => {
    const shubox = create('.missing', options);

    expect(() => shubox.upload(file())).toThrow('.missing');
  });

  it('removes everything on destroy, mid-upload, and can attach again', async () => {
    network.restore();
    network = fakeNetwork({ holdS3: true });
    const shubox = create('#b', { ...options, uploadingTemplate: '(up)' });
    const events: string[] = [];
    for (const name of ['success', 'error', 'canceled', 'queuecomplete']) {
      el('b').addEventListener(`shubox:${name}`, () => events.push(name));
    }
    shubox.upload(file());
    await network.settle();

    shubox.destroy();
    shubox.upload(file());
    await network.settle();

    expect(events).toEqual([]);
    expect((el('b') as HTMLTextAreaElement).value).toBe('(up)');
    expect(el('b').getAttribute('data-shubox-state')).toBeNull();
    expect(el('b').className).toBe('upload');
    expect(document.querySelector('input[type=file]')).toBeNull();
    expect(network.xhrs).toHaveLength(1);
    expect(() => create('#b', options)).not.toThrow();
  });

  it('tells every uploader when the browser goes offline and comes back', () => {
    create('.upload', options);

    window.dispatchEvent(new Event('offline'));
    expect(el('a').dataset.shuboxState).toBe('offline');
    expect(el('b').dataset.shuboxState).toBe('offline');

    window.dispatchEvent(new Event('online'));
    expect(el('a').dataset.shuboxState).toBe('idle');
    expect(el('b').dataset.shuboxState).toBe('idle');
  });

  it('starts offline if the browser is', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    create('#a', options);

    expect(el('a').classList.contains('shubox-offline')).toBe(true);
  });

  it('ignores the network status with offlineCheck: false', () => {
    const listen = vi.spyOn(window, 'addEventListener');
    create('#a', { ...options, offlineCheck: false });

    window.dispatchEvent(new Event('offline'));

    expect(listen).not.toHaveBeenCalled();
    expect(el('a').dataset.shuboxState).toBe('idle');
  });

  it('warns about 2.x options it no longer honours', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    create('#a', { ...options, success: () => {}, transforms: {} } as never);

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('success, transforms');
  });

  it('says nothing about removed options that were switched off', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    create('#a', { ...options, previewsContainer: false, transforms: null } as never);

    expect(warn).not.toHaveBeenCalled();
  });

  it('exposes its key, URLs and version', () => {
    const shubox = create('#a', { uuid: 'u', baseUrl: 'https://x.test' });

    expect(shubox).toMatchObject({
      key: 'u',
      baseUrl: 'https://x.test',
      signatureUrl: 'https://x.test/signatures',
      uploadUrl: 'https://x.test/uploads',
    });
    expect(shubox.version).toMatch(/^\d+\.\d+\.\d+/);
  });
});
