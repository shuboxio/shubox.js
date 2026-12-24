import type { ShuboxError } from '../errors/ShuboxError.js';

import type { UploadFile } from './types.js';

export interface ShuboxFileEventDetail {
  file: UploadFile;
  /** Stops this file. Does nothing once it has reached S3. */
  cancel(): void;
}

export interface ShuboxEventDetails {
  added: ShuboxFileEventDetail;
  /** Fired for each attempt, before the file is appended to `formData`. */
  sending: ShuboxFileEventDetail & { formData: FormData; xhr: XMLHttpRequest };
  progress: ShuboxFileEventDetail;
  success: ShuboxFileEventDetail;
  error: ShuboxFileEventDetail & { error: ShuboxError };
  canceled: ShuboxFileEventDetail;
  timeout: ShuboxFileEventDetail & { timeout: number };
  'retry:start': ShuboxFileEventDetail & { error: ShuboxError; maxRetries: number };
  'retry:attempt': ShuboxFileEventDetail & {
    error: ShuboxError;
    attempt: number;
    delay: number;
    maxRetries: number;
  };
  recovered: ShuboxFileEventDetail & { attemptCount: number };
  /** Once per batch, when every file in it has ended. */
  queuecomplete: Record<string, never>;
}

export type ShuboxEventMap = {
  [Name in keyof ShuboxEventDetails as `shubox:${Name}`]: CustomEvent<ShuboxEventDetails[Name]>;
};

declare global {
  // Merging into the DOM's map is what types `detail` in `addEventListener`.
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface GlobalEventHandlersEventMap extends ShuboxEventMap {}
}

/** Fires a Shubox event on the element. It bubbles, so `document` hears it too. */
export function emit<Name extends keyof ShuboxEventDetails>(
  el: HTMLElement,
  name: Name,
  detail: ShuboxEventDetails[Name],
): void {
  el.dispatchEvent(new CustomEvent(`shubox:${name}`, { bubbles: true, detail }));
}
