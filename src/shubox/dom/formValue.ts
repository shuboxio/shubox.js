import type { UploadFile } from '../core/types';

import { insertAtCursor } from './insertAtCursor';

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
  /** The exact text written while each file was uploading. */
  const placeholders = new WeakMap<UploadFile, string>();

  const placeCursor = (position: number) => {
    // Inputs such as email and number have no cursor, and throw if given one.
    if (field!.selectionStart !== null) field!.setSelectionRange(position, position);
    field!.focus();
  };

  const write = (text: string) => {
    if (!field) return;

    if (options.textBehavior === 'insertAtCursor' && field.tagName === 'TEXTAREA') {
      const start = field.selectionStart ?? field.value.length;
      insertAtCursor(field, text);
      placeCursor(start + text.length);
    } else if (options.textBehavior === 'append') {
      field.value += text;
    } else {
      field.value = text;
    }
  };

  return {
    uploading(file: UploadFile) {
      if (!field || !options.uploadingTemplate) return;

      const text = interpolate(options.uploadingTemplate, file);
      placeholders.set(file, text);
      write(text);
    },

    succeeded(file: UploadFile) {
      if (!field) return;

      const text = interpolate(options.successTemplate, file);
      const placeholder = placeholders.get(file);

      if (placeholder === undefined) {
        write(text);
        return;
      }

      // If the user has deleted the placeholder, leave their text alone.
      const at = field.value.indexOf(placeholder);
      if (at === -1) return;

      field.value = field.value.slice(0, at) + text + field.value.slice(at + placeholder.length);
      placeCursor(at + text.length);
    },
  };
}
