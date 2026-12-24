import { version } from '../../../package.json';
import type { ApiConfig } from '../api/post.js';
import type { FormValueOptions } from '../dom/formValue.js';
import type { Clickable, PickerOptions } from '../input/picker.js';

import type { ExtraParams } from './types.js';

export interface ShuboxUserOptions {
  /** Your Shubox key. `uuid` is accepted as an older name for it. */
  key?: string;
  uuid?: string;
  baseUrl?: string;
  signatureUrl?: string;
  uploadUrl?: string;
  /** MIME types, `type/*` wildcards and `.extensions`, comma separated. `null` allows any. */
  acceptedFiles?: string | null;
  s3Key?: string | null;
  cdn?: string | null;
  extraParams?: ExtraParams;
  successTemplate?: string;
  uploadingTemplate?: string;
  textBehavior?: FormValueOptions['textBehavior'];
  /**
   * Milliseconds. An upload gives up after this long with nothing sent (60000),
   * a call to Shubox after this long in all (30000).
   */
  timeout?: number;
  /** Tries after the first one, for every request. */
  retryAttempts?: number;
  offlineCheck?: boolean;
  /** `true` for the element itself, or a selector or element to click instead. */
  clickable?: Clickable;
  capture?: string;
  /** How many files one batch may hold. */
  maxFiles?: number | null;
  /** In units of 1024 × 1024 bytes. */
  maxFilesize?: number;
}

export interface ResolvedOptions extends FormValueOptions {
  api: ApiConfig;
  uploadTimeout: number;
  cdn: string | null;
  acceptedFiles: string;
  maxFilesize: number;
  maxFiles?: number;
  offlineCheck: boolean;
  clickable: PickerOptions['clickable'];
  capture?: string;
}

/** 2.x options that are now ignored, to the cost of anyone relying on them. */
const REMOVED = [
  'addedfile',
  'sending',
  'success',
  'error',
  'canceled',
  'queuecomplete',
  'removedfile',
  'onRetry',
  'transforms',
  'transformCallbacks',
  'transformName',
  'previewsContainer',
  's3urlTemplate',
];

export function warnAboutRemoved(options: object): void {
  const used = REMOVED.filter((name) => (options as Record<string, unknown>)[name]);
  if (used.length === 0) return;

  console.warn(
    `Shubox 3.0 ignores these options: ${used.join(', ')}. See "Migrating from 2.x" in the README.`,
  );
}

export function resolveOptions(user: ShuboxUserOptions): ResolvedOptions {
  const baseUrl = user.baseUrl || 'https://api.shubox.io';

  return {
    api: {
      signatureUrl: user.signatureUrl || `${baseUrl}/signatures`,
      uploadUrl: user.uploadUrl || `${baseUrl}/uploads`,
      key: user.key || user.uuid || '',
      version,
      s3Key: user.s3Key || undefined,
      extraParams: user.extraParams ?? {},
      timeout: user.timeout || 30000,
      retries: user.retryAttempts ?? 3,
    },
    uploadTimeout: user.timeout || 60000,
    cdn: user.cdn || null,
    acceptedFiles: user.acceptedFiles === undefined ? 'image/*' : (user.acceptedFiles ?? ''),
    maxFilesize: user.maxFilesize ?? 256,
    maxFiles: user.maxFiles ?? undefined,
    successTemplate: user.successTemplate ?? '{{s3url}}',
    uploadingTemplate: user.uploadingTemplate ?? '',
    textBehavior: user.textBehavior ?? 'replace',
    offlineCheck: user.offlineCheck !== false,
    clickable: user.clickable === undefined ? true : user.clickable,
    capture: user.capture,
  };
}
