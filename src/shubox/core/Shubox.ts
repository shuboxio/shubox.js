import { version } from '../../../package.json';
import { shareOut } from '../input/picker.js';

import { resolveOptions, warnAboutRemoved, type ShuboxUserOptions } from './options.js';
import { Uploader } from './Uploader.js';

/** Elements that have an uploader, across every Shubox. */
const attached = new WeakSet<Element>();

/** Makes every element matching `selector` an upload target. */
export default class Shubox {
  readonly key: string;
  readonly baseUrl: string;
  readonly signatureUrl: string;
  readonly uploadUrl: string;
  readonly version: string = version;
  private readonly selector: string;
  private readonly elements: HTMLElement[];
  private readonly uploaders: Uploader[];
  private readonly listeners = new AbortController();

  constructor(selector: string = '.shubox', options: ShuboxUserOptions = {}) {
    warnAboutRemoved(options);
    const resolved = resolveOptions(options);

    this.selector = selector;
    this.key = resolved.api.key;
    this.baseUrl = options.baseUrl || 'https://api.shubox.io';
    this.signatureUrl = resolved.api.signatureUrl;
    this.uploadUrl = resolved.api.uploadUrl;

    this.elements = Array.from(document.querySelectorAll<HTMLElement>(selector));
    if (this.elements.some((element) => attached.has(element))) {
      throw new Error('Shubox already attached.');
    }

    // Looked up before anything is attached, as a mistake in the selector throws.
    const { clickable } = resolved;
    const shared =
      typeof clickable === 'string' || clickable instanceof HTMLElement
        ? shareOut(clickable, this.elements)
        : null;
    if (shared && !shared.found && this.elements.length) {
      console.warn(
        `Shubox: clickable "${String(clickable)}" matches nothing, so no file dialog will open.`,
      );
    }

    this.uploaders = this.elements.map((element) => {
      attached.add(element);
      return new Uploader(
        element,
        shared ? { ...resolved, clickable: shared.shares.get(element)! } : resolved,
      );
    });

    if (resolved.offlineCheck) {
      const { signal } = this.listeners;
      const setOffline = (offline: boolean) => () => {
        this.uploaders.forEach((uploader) => uploader.setOffline(offline));
      };
      window.addEventListener('offline', setOffline(true), { signal });
      window.addEventListener('online', setOffline(false), { signal });
    }
  }

  /** Uploads a file through the first matched element. */
  upload(file: File): void {
    if (this.listeners.signal.aborted) {
      throw new Error('Shubox: upload() was called after destroy().');
    }

    const [first] = this.uploaders;
    if (!first) throw new Error(`Shubox: no element matches "${this.selector}".`);

    first.add(file);
  }

  /** Aborts uploads and removes listeners, inputs and state. The elements can be used again. */
  destroy(): void {
    this.listeners.abort();
    this.uploaders.forEach((uploader) => uploader.destroy());
    this.elements.forEach((element) => attached.delete(element));
    this.elements.length = 0;
  }
}
