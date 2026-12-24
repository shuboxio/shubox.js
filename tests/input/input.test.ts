// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { attachDrop } from '../../src/shubox/input/drop';
import { attachPaste } from '../../src/shubox/input/paste';
import { attachPicker, type PickerOptions } from '../../src/shubox/input/picker';

const file = (name = 'a.png') => new File(['x'], name, { type: 'image/png' });

let el: HTMLElement;
let controller: AbortController;
let onFiles: ReturnType<typeof vi.fn<(files: File[]) => void>>;

beforeEach(() => {
  document.body.innerHTML =
    '<div id="el"><span id="child">c</span><button id="btn">b</button></div><p id="other">o</p>';
  el = document.getElementById('el')!;
  controller = new AbortController();
  onFiles = vi.fn();
});

afterEach(() => controller.abort());

describe('attachDrop', () => {
  let onHover: ReturnType<typeof vi.fn<(over: boolean) => void>>;

  const drag = (type: string, target: Element, data: object, relatedTarget?: Element) => {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, relatedTarget });
    Object.defineProperty(event, 'dataTransfer', { value: data });
    target.dispatchEvent(event);
    return event;
  };
  const files = (...list: File[]) => ({ types: ['Files'], files: list });
  const text = { types: ['text/plain'], files: [] };

  beforeEach(() => {
    onHover = vi.fn();
    attachDrop(el, { onFiles, onHover, signal: controller.signal });
  });

  it('takes dropped files and stops the browser opening them', () => {
    const dropped = file();
    expect(drag('dragover', el, files()).defaultPrevented).toBe(true);
    const event = drag('drop', el, files(dropped));

    expect(event.defaultPrevented).toBe(true);
    expect(onFiles).toHaveBeenCalledWith([dropped]);
    expect(onHover).toHaveBeenLastCalledWith(false);
  });

  it.each([
    ['all', 'copy'],
    ['copy', 'copy'],
    ['move', 'move'],
    ['linkMove', 'move'],
  ])('answers a drag that allows %s with %s, so the drop is not refused', (allowed, effect) => {
    const data = { ...files(file()), effectAllowed: allowed, dropEffect: 'none' };
    drag('dragover', el, data);

    expect(data.dropEffect).toBe(effect);
  });

  it('leaves dragged text to the browser', () => {
    for (const type of ['dragenter', 'dragover', 'drop']) {
      expect(drag(type, el, text).defaultPrevented).toBe(false);
    }
    expect(onHover).not.toHaveBeenCalled();
    expect(onFiles).not.toHaveBeenCalled();
  });

  it('stays hovered while the pointer moves over children', () => {
    const child = document.getElementById('child')!;
    drag('dragenter', el, files());
    drag('dragleave', el, files(), child);
    drag('dragleave', child, files(), el);
    expect(onHover).not.toHaveBeenCalledWith(false);

    drag('dragleave', el, files(), document.getElementById('other')!);
    expect(onHover).toHaveBeenLastCalledWith(false);
  });

  it('stops listening when aborted', () => {
    controller.abort();
    drag('drop', el, files(file()));

    expect(onFiles).not.toHaveBeenCalled();
  });
});

describe('attachPicker', () => {
  let opened: ReturnType<typeof vi.fn<() => void>>;

  const attach = (over: Partial<PickerOptions> = {}) => {
    attachPicker(el, {
      onFiles,
      signal: controller.signal,
      accept: 'image/*',
      multiple: true,
      clickable: true,
      ...over,
    });
    const input = document.querySelector('input[type=file]') as HTMLInputElement | null;
    if (input) input.click = opened;
    return input!;
  };
  const click = (id: string) => {
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    document.getElementById(id)!.dispatchEvent(event);
    return event;
  };

  beforeEach(() => {
    opened = vi.fn();
  });

  it('adds a hidden file input with the given attributes', () => {
    const input = attach({ accept: '.psd', multiple: false, capture: 'user' });

    expect(input.hidden).toBe(true);
    expect(input.accept).toBe('.psd');
    expect(input.multiple).toBe(false);
    expect(input.getAttribute('capture')).toBe('user');
  });

  it('opens on a click on the element or anything inside it', () => {
    attach();
    click('el');
    click('child');

    expect(opened).toHaveBeenCalledTimes(2);
  });

  it('leaves clicks on controls inside the element to them', () => {
    attach();
    click('btn');

    expect(opened).not.toHaveBeenCalled();
  });

  it.each([false, null, ''])('never opens when clickable is %j', (clickable) => {
    attach({ clickable });

    expect(document.querySelector('input[type=file]')).toBeNull();
  });

  it('opens from a selector or an element instead, without submitting forms', () => {
    attach({ clickable: '#btn' });
    click('el');
    expect(opened).not.toHaveBeenCalled();

    expect(click('btn').defaultPrevented).toBe(true);
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it('accepts an element as the thing to click', () => {
    attach({ clickable: document.getElementById('other')! });
    click('other');

    expect(opened).toHaveBeenCalledTimes(1);
  });

  it('does not open while disabled', () => {
    attach({ disabled: () => true });
    click('el');

    expect(opened).not.toHaveBeenCalled();
  });

  it('still stops a button submitting its form while disabled', () => {
    attach({ clickable: '#btn', disabled: () => true });

    expect(click('btn').defaultPrevented).toBe(true);
    expect(opened).not.toHaveBeenCalled();
  });

  it('hands over the chosen files and resets, so the same file can be picked again', () => {
    const input = attach();
    const chosen = file();
    const reset = vi.fn();
    Object.defineProperty(input, 'files', { value: [chosen] });
    Object.defineProperty(input, 'value', { set: reset, get: () => 'x' });

    input.dispatchEvent(new Event('change'));

    expect(onFiles).toHaveBeenCalledWith([chosen]);
    expect(reset).toHaveBeenCalledWith('');
  });

  it('removes the input and its listeners when aborted', () => {
    attach();
    controller.abort();
    click('el');

    expect(document.querySelector('input[type=file]')).toBeNull();
    expect(opened).not.toHaveBeenCalled();
  });
});

describe('attachPaste', () => {
  const paste = (items: object[]) => {
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: { items } });
    el.dispatchEvent(event);
    return event;
  };
  const item = (value: File) => ({ kind: 'file', getAsFile: () => value });

  beforeEach(() => attachPaste(el, { onFiles, signal: controller.signal }));

  it('takes every pasted file', () => {
    const first = file('1.png');
    const second = file('2.png');
    paste([item(first), { kind: 'string' }, item(second)]);

    expect(onFiles).toHaveBeenCalledWith([first, second]);
  });

  it('leaves pasted text alone', () => {
    const event = paste([{ kind: 'string' }]);

    expect(onFiles).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it('stops listening when aborted', () => {
    controller.abort();
    paste([item(file())]);

    expect(onFiles).not.toHaveBeenCalled();
  });
});
