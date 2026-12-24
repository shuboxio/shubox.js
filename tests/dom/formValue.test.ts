// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import type { UploadFile } from '../../src/shubox/core/types';
import { createFormWriter, interpolate } from '../../src/shubox/dom/formValue';

const uploadFile = (name = 'a.png', over: Partial<UploadFile> = {}) =>
  Object.assign(new File(['hi'], name, { type: 'image/png' }), {
    status: 'uploading' as const,
    progress: 0,
    ...over,
  }) as UploadFile;

const textarea = (value = '', cursor = value.length) => {
  const el = document.createElement('textarea');
  el.value = value;
  el.setSelectionRange(cursor, cursor);
  return el;
};

const writer = (el: HTMLElement, over = {}) =>
  createFormWriter(el, {
    successTemplate: '<{{s3url}}>',
    uploadingTemplate: '',
    textBehavior: 'replace',
    ...over,
  });

describe('interpolate', () => {
  it('fills every placeholder, every time it appears', () => {
    const file = uploadFile('a.png', { s3: 'k/a.png', s3url: 'u', width: 3, height: 4 });

    expect(
      interpolate(
        '{{name}} {{name}} {{s3}} {{s3url}} {{width}}x{{height}} {{size}} {{type}}',
        file,
      ),
    ).toBe('a.png a.png k/a.png u 3x4 2 image/png');
  });

  it('leaves unknown values empty and unknown placeholders alone', () => {
    expect(interpolate('[{{width}}|{{s3url}}|{{other}}]', uploadFile())).toBe('[||{{other}}]');
  });

  it('inserts a file name literally, whatever is in it', () => {
    const file = uploadFile('$&{{s3url}}.png', { s3url: 'u' });

    expect(interpolate('{{name}}', file)).toBe('$&{{s3url}}.png');
  });
});

describe('createFormWriter', () => {
  const done = (name = 'a.png', url = 'u') => uploadFile(name, { s3url: url });

  it('replaces the value', () => {
    const el = textarea('old');
    writer(el).succeeded(done());

    expect(el.value).toBe('<u>');
  });

  it('appends to the value', () => {
    const el = textarea('old ');
    writer(el, { textBehavior: 'append' }).succeeded(done());

    expect(el.value).toBe('old <u>');
  });

  it('inserts at the cursor and leaves the cursor after it', () => {
    const el = textarea('<u> ab|cd', 6);
    writer(el, { textBehavior: 'insertAtCursor' }).succeeded(done());

    expect(el.value).toBe('<u> ab<u>|cd');
    expect(el.selectionStart).toBe(9);
    expect(el.selectionEnd).toBe(9);
  });

  it('replaces the value of an input even when asked to insert at the cursor', () => {
    const el = document.createElement('input');
    el.value = 'old';
    writer(el, { textBehavior: 'insertAtCursor' }).succeeded(done());

    expect(el.value).toBe('<u>');
  });

  it('does not touch the field during an upload without an uploading template', () => {
    const el = textarea('old', 1);
    writer(el).uploading(uploadFile());

    expect(el.value).toBe('old');
    expect(el.selectionStart).toBe(1);
  });

  it('replaces the placeholder of each file, in whatever order they finish', () => {
    const el = textarea('text ');
    const form = writer(el, {
      textBehavior: 'append',
      uploadingTemplate: '(up {{name}} {{s3url}})',
    });
    const first = uploadFile('1.png');
    const second = uploadFile('2.png');

    form.uploading(first);
    form.uploading(second);
    second.s3url = 'u2';
    form.succeeded(second);
    first.s3url = 'u1';
    form.succeeded(first);

    expect(el.value).toBe('text <u1><u2>');
  });

  it('respects a placeholder the user has deleted', () => {
    const el = textarea('');
    const form = writer(el, { uploadingTemplate: '(up)' });
    const file = done();

    form.uploading(file);
    el.value = 'typed instead';
    form.succeeded(file);

    expect(el.value).toBe('typed instead');
  });

  it('copes with an input that has no cursor', () => {
    const el = document.createElement('input');
    el.type = 'email';
    const form = writer(el, { uploadingTemplate: '(up)' });
    const file = done();

    form.uploading(file);
    form.succeeded(file);

    expect(el.value).toBe('<u>');
  });

  it('does nothing to an element that is not a form field', () => {
    const el = document.createElement('div');
    el.textContent = 'hi';
    const form = writer(el, { uploadingTemplate: '(up)' });

    form.uploading(done());
    form.succeeded(done());

    expect(el.textContent).toBe('hi');
  });
});
