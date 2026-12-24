// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';

import { clearState, renderState, type ElementState } from '../../src/shubox/dom/state';

describe('renderState', () => {
  let el: HTMLElement;
  const classes = () => [...el.classList].sort();

  beforeEach(() => {
    el = document.createElement('div');
    el.className = 'mine';
  });

  it.each<[ElementState, string[]]>([
    ['idle', []],
    ['dragover', []],
    ['uploading', ['shubox-uploading']],
    ['success', ['shubox-success']],
    ['error', ['shubox-error']],
    ['offline', ['shubox-offline']],
  ])('marks %s with an attribute and at most one shubox class', (state, expected) => {
    renderState(el, 'uploading', 0);
    renderState(el, state, 0);

    expect(el.dataset.shuboxState).toBe(state);
    expect(classes()).toEqual(['mine', ...expected]);
    expect(el.hasAttribute('data-shubox-offline')).toBe(state === 'offline');
  });

  it('exposes progress to CSS as 0 to 1, and as a percentage except when idle', () => {
    renderState(el, 'uploading', 0.425);
    expect(el.style.getPropertyValue('--shubox-progress')).toBe('0.425');
    expect(el.dataset.shuboxProgress).toBe('43');

    renderState(el, 'idle', 0);
    expect(el.style.getPropertyValue('--shubox-progress')).toBe('0');
    expect(el.hasAttribute('data-shubox-progress')).toBe(false);
  });

  it('removes everything it added', () => {
    renderState(el, 'offline', 0.5);
    clearState(el);

    expect(classes()).toEqual(['mine']);
    expect(el.getAttributeNames()).toEqual(['class', 'style']);
    expect(el.getAttribute('style')).toBe('');
  });
});
