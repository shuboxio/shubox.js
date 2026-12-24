// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';

import { resolveOptions } from '../../src/shubox/core/options';
import { Uploader } from '../../src/shubox/core/Uploader';
import { fakeNetwork } from '../support/network';

import { file, mount } from './harness';

describe('events', () => {
  let network: ReturnType<typeof fakeNetwork>;

  afterEach(() => network.restore());

  it('carry the file and a cancel function, except queuecomplete', async () => {
    network = fakeNetwork();
    const { uploader, seen } = mount();

    uploader.add(file());
    await network.settle();

    for (const event of seen.filter((e) => e.type !== 'queuecomplete')) {
      expect(event.detail.file.name).toBe('a.txt');
      expect(event.detail.cancel).toBeTypeOf('function');
    }
    expect(seen.at(-1)!.detail).toEqual({});
  });

  it('bubble, so one listener on document hears every uploader and which it was', async () => {
    network = fakeNetwork();
    document.body.innerHTML = '<div id="a"></div><div id="b"></div>';
    const options = resolveOptions({ key: 'k', acceptedFiles: 'text/plain' });
    const [a, b] = ['a', 'b'].map((id) => document.getElementById(id)!);
    const uploaders = [new Uploader(a, options), new Uploader(b, options)];
    const targets: string[] = [];
    document.addEventListener('shubox:success', (event) =>
      targets.push((event.target as HTMLElement).id),
    );

    uploaders[1].add(file());
    await network.settle();

    expect(targets).toEqual(['b']);
    expect(b.dataset.shuboxState).toBe('success');
    expect(a.dataset.shuboxState).toBe('idle');
    uploaders.forEach((uploader) => uploader.destroy());
  });
});

describe('resolveOptions', () => {
  it('fills in the defaults', () => {
    expect(resolveOptions({})).toMatchObject({
      api: {
        signatureUrl: 'https://api.shubox.io/signatures',
        uploadUrl: 'https://api.shubox.io/uploads',
        key: '',
        extraParams: {},
        timeout: 30000,
        retries: 3,
      },
      uploadTimeout: 60000,
      acceptedFiles: 'image/*',
      maxFilesize: 256,
      successTemplate: '{{s3url}}',
      uploadingTemplate: '',
      textBehavior: 'replace',
      offlineCheck: true,
      clickable: true,
    });
  });

  it('takes a base URL, a uuid in place of a key, one timeout and no retries', () => {
    const resolved = resolveOptions({
      baseUrl: 'https://x.test',
      uuid: 'u',
      timeout: 5,
      retryAttempts: 0,
      acceptedFiles: null,
      s3Key: null,
    });

    expect(resolved.api).toMatchObject({
      signatureUrl: 'https://x.test/signatures',
      uploadUrl: 'https://x.test/uploads',
      key: 'u',
      timeout: 5,
      retries: 0,
    });
    expect(resolved.api.s3Key).toBeUndefined();
    expect(resolved.uploadTimeout).toBe(5);
    expect(resolved.acceptedFiles).toBe('');
  });
});
