// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { readDimensions } from '../../src/shubox/files/dimensions';

const png = () => new File(['x'], 'a.png', { type: 'image/png' });

describe('readDimensions', () => {
  let created: number;
  let outcome: 'load' | 'error';
  const revoke = vi.fn();

  class FakeImage {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    naturalWidth = 640;
    naturalHeight = 480;

    constructor() {
      created++;
    }

    decode() {
      return Promise.resolve();
    }

    set src(_value: string) {
      queueMicrotask(() => (outcome === 'load' ? this.onload?.() : this.onerror?.()));
    }
  }

  beforeEach(() => {
    created = 0;
    outcome = 'load';
    revoke.mockClear();
    vi.stubGlobal('Image', FakeImage);
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = revoke;
  });

  afterEach(() => vi.unstubAllGlobals());

  it('reads the natural size of an image', async () => {
    await expect(readDimensions(png())).resolves.toEqual({ width: 640, height: 480 });
    expect(revoke).toHaveBeenCalledWith('blob:x');
  });

  it('leaves the size unset when the image cannot be decoded', async () => {
    outcome = 'error';

    await expect(readDimensions(png())).resolves.toEqual({});
    expect(revoke).toHaveBeenCalledWith('blob:x');
  });

  it('does not try to read other files', async () => {
    const text = new File(['x'], 'a.txt', { type: 'text/plain' });

    await expect(readDimensions(text)).resolves.toEqual({});
    expect(created).toBe(0);
  });

  it('does not wait in an environment that cannot load images, such as jsdom', async () => {
    vi.unstubAllGlobals();

    await expect(readDimensions(png())).resolves.toEqual({});
  });
});
