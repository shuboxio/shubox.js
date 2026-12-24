import { version } from '../../../package.json';
import type { ApiConfig } from '../api/post';
import type { FormValueOptions } from '../dom/formValue';
import type { PickerOptions } from '../input/picker';

import type { ExtraParams } from './types';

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
  /** Milliseconds, for every request. Defaults to 60000 for uploads, 30000 otherwise. */
  timeout?: number;
  /** Tries after the first one, for every request. */
  retryAttempts?: number;
  offlineCheck?: boolean;
  /** `true` for the element itself, or a selector or element to click instead. */
  clickable?: PickerOptions['clickable'];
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
