import type { UploadFile } from '../core/types.js';

import { insertAtCursor } from './insertAtCursor.js';

export interface FormValueOptions {
  successTemplate: string;
  uploadingTemplate: string;
  textBehavior: 'replace' | 'append' | 'insertAtCursor';
}

type Field = HTMLInputElement | HTMLTextAreaElement;

const PLACEHOLDER = /\{\{(height|width|name|s3|s3url|size|type)\}\}/g;

/** Fills a template from the file, literally and in one pass. */
export function interpolate(template: string, file: UploadFile): string {
  return template.replace(PLACEHOLDER, (_match, key: keyof UploadFile) => String(file[key] ?? ''));
}

/** Keeps an input or textarea in step with its uploads. Other elements are left alone. */
export function createFormWriter(el: HTMLElement, options: FormValueOptions) {
  const field = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' ? (el as Field) : null;
  /** What stands in the field for each file: its placeholder, then its link. */
  const written = new WeakMap<UploadFile, { text: string; uploading: boolean }>();
  const atCursor = options.textBehavior === 'insertAtCursor' && field?.tagName === 'TEXTAREA';
  /** Whether each file adds to the field, rather than taking it over. */
  const accumulates = atCursor || options.textBehavior === 'append';

  const placeCursor = (position: number) => {
    // Inputs such as email and number have no cursor, and throw if given one.
    if (field!.selectionStart !== null) field!.setSelectionRange(position, position);
    field!.focus();
  };

  const write = (text: string) => {
    if (!field) return;

    if (atCursor) {
      const start = field.selectionStart ?? field.value.length;
      insertAtCursor(field, text);
      placeCursor(start + text.length);
    } else if (options.textBehavior === 'append') {
      field.value += text;
    } else {
      field.value = text;
    }
  };

  /** Writes `text` ahead of what is at `at`, keeping the cursor on the same text. */
  const insertAhead = (at: number, text: string) => {
    const cursor = field!.selectionStart ?? field!.value.length;
    field!.value = field!.value.slice(0, at) + text + field!.value.slice(at);
    if (atCursor) placeCursor(cursor >= at ? cursor + text.length : cursor);
  };

  /** Swaps a placeholder for `text`. Returns where that ends, unless the user deleted it. */
  const swap = (placeholder: string, text: string) => {
    const at = field!.value.indexOf(placeholder);
    if (at === -1) return null;

    field!.value = field!.value.slice(0, at) + text + field!.value.slice(at + placeholder.length);
    return at + text.length;
  };

  return {
    /** `later` are the files picked after this one. */
    uploading(file: UploadFile, later: UploadFile[] = []) {
      if (!field || !options.uploadingTemplate) return;

      const text = interpolate(options.uploadingTemplate, file);

      // Files are ready in any order, but belong in the field in the order picked.
      const ahead = (accumulates ? later : [])
        .map((other) => written.get(other)?.text)
        .map((other) => (other ? field.value.indexOf(other) : -1))
        .filter((at) => at !== -1);
      if (ahead.length) insertAhead(Math.min(...ahead), text);
      else write(text);

      written.set(file, { text, uploading: true });
    },

    succeeded(file: UploadFile) {
      if (!field) return;

      const text = interpolate(options.successTemplate, file);
      const entry = written.get(file);

      if (!entry?.uploading) {
        write(text);
        return;
      }

      // If the user has deleted the placeholder, leave their text alone.
      const end = swap(entry.text, text);
      if (end === null) return;

      written.set(file, { text, uploading: false });
      placeCursor(end);
    },

    /** For an upload that will not be heard of again. A file already sent keeps its link. */
    abandoned(file: UploadFile) {
      const entry = written.get(file);
      if (!field || !entry?.uploading) return;

      swap(entry.text, file.s3url ? interpolate(options.successTemplate, file) : '');
      written.delete(file);
    },
  };
}
