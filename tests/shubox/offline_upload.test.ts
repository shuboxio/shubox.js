// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Shubox from '../../src/shubox/core/Shubox';
import { OfflineError } from '../../src/shubox/errors';

describe('uploading while offline', () => {
  const file = () => new File(['x'], 'photo.png', { type: 'image/png' }) as any;
  let onError: ReturnType<typeof vi.fn>;
  let shubox: Shubox;

  beforeEach(() => {
    document.body.innerHTML = '<div id="upload"></div>';
    onError = vi.fn();
    shubox = new Shubox('#upload', { key: 'test', error: onError });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  });

  afterEach(() => vi.restoreAllMocks());

  it('tells the error callback straight away when upload() is called', () => {
    shubox.upload(file());

    expect(onError).toHaveBeenCalledOnce();
    expect(onError.mock.calls[0][1]).toBeInstanceOf(OfflineError);
  });

  it('tells the error callback straight away when a file is dropped or pasted', async () => {
    const done = vi.fn();

    await shubox.callbacks.accept!(file(), done);

    expect(onError).toHaveBeenCalledOnce();
    expect(onError.mock.calls[0][1]).toBeInstanceOf(OfflineError);
    expect(done).not.toHaveBeenCalled();
  });
});
