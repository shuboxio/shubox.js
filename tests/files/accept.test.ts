import { describe, expect, it } from 'vitest';

import { rejectReason } from '../../src/shubox/files/accept';

const file = (name: string, type: string, size = 2) => {
  const value = new File(['hi'], name, { type });
  Object.defineProperty(value, 'size', { value: size });
  return value;
};

const rules = (over: Record<string, unknown> = {}) => ({
  acceptedFiles: 'image/*',
  maxFilesize: 256,
  ...over,
});

describe('rejectReason', () => {
  it('accepts a type that matches a wildcard', () => {
    expect(rejectReason(file('a.png', 'image/png'), rules(), 0)).toBeNull();
  });

  it('accepts an exact type and an extension, ignoring case and spaces', () => {
    const list = rules({ acceptedFiles: 'application/pdf, .psd' });

    expect(rejectReason(file('a.pdf', 'application/pdf'), list, 0)).toBeNull();
    expect(rejectReason(file('A.PSD', ''), list, 0)).toBeNull();
  });

  it('accepts anything when no types are given', () => {
    expect(rejectReason(file('a.txt', 'text/plain'), rules({ acceptedFiles: '' }), 0)).toBeNull();
  });

  it('rejects another type', () => {
    expect(rejectReason(file('a.txt', 'text/plain'), rules(), 0)).toBe(
      "You can't upload files of this type.",
    );
  });

  it('rejects a file over maxFilesize, counted in units of 1024 × 1024', () => {
    const limit = rules({ maxFilesize: 1 });

    expect(rejectReason(file('a.png', 'image/png', 1048576), limit, 0)).toBeNull();
    expect(rejectReason(file('a.png', 'image/png', 1048577), limit, 0)).toBe('File is too big.');
  });

  it('rejects once the batch holds maxFiles', () => {
    const limit = rules({ maxFiles: 2 });

    expect(rejectReason(file('a.png', 'image/png'), limit, 1)).toBeNull();
    expect(rejectReason(file('a.png', 'image/png'), limit, 2)).toBe(
      'You can not upload any more files.',
    );
  });
});
