// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import { insertAtCursor } from '../../src/shubox/dom/insertAtCursor';

describe('insertAtCursor', () => {
  const textarea = (value: string, start: number, end = start) => {
    const el = document.createElement('textarea');
    el.value = value;
    el.setSelectionRange(start, end);
    return el;
  };

  it('inserts at the cursor', () => {
    const el = textarea('hello world', 5);
    insertAtCursor(el, ', there');
    expect(el.value).toBe('hello, there world');
  });

  it('replaces the selected text', () => {
    const el = textarea('hello world', 6, 11);
    insertAtCursor(el, 'there');
    expect(el.value).toBe('hello there');
  });

  it('inserts into an empty textarea', () => {
    const el = textarea('', 0);
    insertAtCursor(el, 'url');
    expect(el.value).toBe('url');
  });
});
