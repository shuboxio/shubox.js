import { notifyComplete } from '../api/complete.js';
import type { RetryOptions } from '../api/retry.js';
import { withRetry } from '../api/retry.js';
import { postToS3 } from '../api/s3.js';
import { fetchSignature } from '../api/signature.js';
import { createFormWriter } from '../dom/formValue.js';
import { clearState, renderState, type ElementState } from '../dom/state.js';
import {
  OfflineError,
  ShuboxError,
  TimeoutError,
  UploadError,
  ValidationError,
} from '../errors/ShuboxError.js';
import { rejectReason } from '../files/accept.js';
import { readDimensions } from '../files/dimensions.js';
import { attachDrop } from '../input/drop.js';
import { attachPaste } from '../input/paste.js';
import { attachPicker } from '../input/picker.js';
import { filenameFromFile } from '../utils/filenameFromFile.js';

import { emit, type ShuboxEventDetails, type ShuboxFileEventDetail } from './events.js';
import type { ResolvedOptions } from './options.js';
import type { SignatureResponse, UploadFile } from './types.js';

const CONCURRENCY = 2;

/** Files any uploader is working on. One File object must not be uploaded twice at once. */
const inFlight = new WeakSet<File>();

/** The files added from the moment nothing was uploading until nothing is again. */
interface Batch {
  files: UploadFile[];
  /** Files not yet ended. */
  pending: number;
  failed: boolean;
  succeeded: boolean;
  /** `queuecomplete` has been fired. */
  closed: boolean;
  /** What is still to be told about files that have ended, in order. */
  owed: (() => void)[];
}

interface Job {
  file: UploadFile;
  batch: Batch;
  controller: AbortController;
  started: boolean;
  /** The file is in S3, so it can no longer fail or be canceled. */
  uploaded: boolean;
  ended: boolean;
  retries: number;
  /** The timeout of the request being made. */
  timeout: number;
}

type FileEvent = Exclude<keyof ShuboxEventDetails, 'queuecomplete'>;
type Extra<Name extends FileEvent> = Omit<ShuboxEventDetails[Name], keyof ShuboxFileEventDetail>;

const newBatch = (): Batch => ({
  files: [],
  pending: 0,
  failed: false,
  succeeded: false,
  closed: false,
  owed: [],
});

const offlineError = () =>
  new OfflineError('Cannot upload while offline. Please check your internet connection.');

/** Everything Shubox does for one element: its inputs, its queue and its state. */
export class Uploader {
  private jobs: Job[] = [];
  private batch: Batch = { ...newBatch(), closed: true };
  private running = 0;
  private hovering = false;
  private offline: boolean;
  private destroyed = false;
  private readonly listeners = new AbortController();
  private readonly form: ReturnType<typeof createFormWriter>;

  constructor(
    private readonly el: HTMLElement,
    private readonly options: ResolvedOptions,
  ) {
    this.offline = browserIsOffline(options);
    this.form = createFormWriter(el, options);

    const { signal } = this.listeners;
    const onFiles = (files: File[]) => this.add(...files);
    attachDrop(el, {
      onFiles,
      signal,
      onHover: (over) => {
        this.hovering = over;
        this.render();
      },
    });
    attachPaste(el, { onFiles, signal });
    attachPicker(el, {
      onFiles,
      signal,
      accept: options.acceptedFiles,
      multiple: options.maxFiles !== 1,
      capture: options.capture,
      clickable: options.clickable,
      disabled: () => this.offline,
    });

    this.render();
  }

  /** Queues files. Those given together belong to the same batch. */
  add(...files: File[]): void {
    if (this.destroyed || files.length === 0) return;

    // A listener for `queuecomplete` may itself start the next batch.
    if (!this.batch.pending) this.closeBatch(this.batch);
    if (!this.batch.pending) this.batch = newBatch();

    const batch = this.batch;
    // Held open until every file is registered.
    batch.pending++;
    for (const file of files) this.register(file, batch);
    this.pump();
    if (--batch.pending === 0) this.closeBatch(batch);
  }

  /** While offline, unfinished uploads fail and new files are refused. */
  setOffline(offline: boolean): void {
    if (this.destroyed || offline === this.offline) return;
    this.offline = offline;

    if (offline) {
      for (const job of this.jobs.filter((job) => !job.uploaded)) {
        if (job.ended) continue;
        job.controller.abort();
        this.fail(job, offlineError());
      }
    }

    this.render();
  }

  /** Aborts uploads and removes everything added to the element. */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.listeners.abort();

    for (const job of this.jobs) {
      inFlight.delete(job.file);
      this.form.abandoned(job.file);
      // A file already in S3 is left to finish telling Shubox about itself.
      if (!job.uploaded) job.controller.abort();
    }
    this.jobs = [];
    clearState(this.el);
  }

  private register(file: File, batch: Batch): void {
    if (this.destroyed) return;

    const given = asFile(file);
    const reason = rejectReason(given, this.options, batch.files.length);
    // The `offline` event may not have arrived yet, so ask the browser too.
    const offline = this.offline || browserIsOffline(this.options);
    const refusal = offline ? offlineError() : reason ? new ValidationError(reason) : null;
    // Refusing a file must not wipe what an earlier upload of it recorded.
    const uploaded = (given as Partial<UploadFile>).s3url;
    const upload = reset(refusal && uploaded ? copyOf(given) : given);

    if (refusal) {
      upload.status = 'error';
      batch.failed = true;
      this.render();
      this.emit('error', upload, null, { error: refusal });
      return;
    }

    const job: Job = {
      file: upload,
      batch,
      controller: new AbortController(),
      started: false,
      uploaded: false,
      ended: false,
      retries: 0,
      timeout: this.options.api.timeout,
    };
    inFlight.add(upload);
    batch.files.push(upload);
    batch.pending++;
    this.jobs.push(job);
    this.render();
    this.emit('added', upload, job, {});
  }

  private pump(): void {
    while (!this.offline && this.running < CONCURRENCY) {
      const job = this.jobs.find((job) => !job.started);
      if (!job) return;

      job.started = true;
      this.running++;
      void this.run(job).finally(() => {
        this.running--;
        this.pump();
      });
    }
  }

  private async run(job: Job): Promise<void> {
    const { file } = job;
    const { signal } = job.controller;

    try {
      // Lets listeners still handling `added` cancel before anything is sent.
      await null;
      signal.throwIfAborted();
      file.status = 'uploading';

      const signature = await fetchSignature(this.options.api, file, {
        signal,
        onRetry: this.onRetry(job),
      });
      const { width, height } = await readDimensions(file);
      signal.throwIfAborted();
      Object.assign(file, { width, height, s3: signature.key });
      this.form.uploading(file, job.batch.files.slice(job.batch.files.indexOf(file) + 1));

      const url = await this.send(job, signature);
      job.uploaded = true;
      file.progress = 1;
      file.s3url = this.publicUrl(url, signature.aws_endpoint);
      this.render();

      // The file is uploaded whether or not this call gets through.
      let unreported: ShuboxError | null = null;
      try {
        await notifyComplete(this.options.api, file, { signal });
      } catch (error) {
        unreported = asShuboxError(error);
      }
      if (this.destroyed) return;

      file.status = 'success';
      job.batch.succeeded = true;
      this.end(
        job,
        () => this.form.succeeded(file),
        () => {
          if (job.retries && !unreported) {
            this.emit('recovered', file, job, { attemptCount: job.retries + 1 });
          }
        },
        () => this.emit('success', file, job, {}),
        () => {
          if (unreported) this.emit('error', file, job, { error: unreported });
        },
      );
    } catch (error) {
      // Canceled, offline and destroyed jobs have already been dealt with.
      if (job.ended || this.destroyed) return;
      this.fail(job, asShuboxError(error));
    }
  }

  private send(job: Job, signature: SignatureResponse): Promise<string> {
    const { file } = job;
    const { signal } = job.controller;
    const fields = Object.fromEntries(
      Object.entries(signature).filter(
        (entry): entry is [string, string] => entry[1] !== undefined,
      ),
    );
    job.timeout = this.options.uploadTimeout;

    const attempt = () => {
      file.progress = 0;
      this.render();

      return postToS3(signature.aws_endpoint, fields, file, {
        timeout: job.timeout,
        signal,
        beforeSend: (formData, xhr) => this.emit('sending', file, job, { formData, xhr }),
        onProgress: (fraction) => {
          file.progress = fraction;
          this.render();
          this.emit('progress', file, job, {});
        },
      });
    };

    return withRetry(attempt, {
      signal,
      retries: this.options.api.retries,
      onRetry: this.onRetry(job),
    });
  }

  private onRetry(job: Job): NonNullable<RetryOptions['onRetry']> {
    return (attempt, delay, error) => {
      const maxRetries = this.options.api.retries;
      this.reportTimeout(job, error);
      if (job.retries++ === 0) this.emit('retry:start', job.file, job, { error, maxRetries });
      this.emit('retry:attempt', job.file, job, { error, attempt, delay, maxRetries });
    };
  }

  private reportTimeout(job: Job, error: ShuboxError): void {
    if (error instanceof TimeoutError) {
      this.emit('timeout', job.file, job, { timeout: job.timeout });
    }
  }

  private cancel(job: Job): void {
    if (job.ended || job.uploaded || this.destroyed) return;

    job.controller.abort();
    job.file.status = 'canceled';
    this.end(job, () => this.emit('canceled', job.file, job, {}));
  }

  private fail(job: Job, error: ShuboxError): void {
    job.file.status = 'error';
    job.batch.failed = true;
    this.end(
      job,
      () => this.reportTimeout(job, error),
      () => this.emit('error', job.file, job, { error }),
    );
    explainSandbox(error);
  }

  /** Settles the batch, then tells listeners, then reports the batch if it is done. */
  private end(job: Job, ...reports: (() => void)[]): void {
    job.ended = true;
    this.jobs = this.jobs.filter((other) => other !== job);
    inFlight.delete(job.file);
    job.batch.pending--;
    this.render();
    job.batch.owed.push(...reports);
    this.tell(job.batch);
    if (job.batch.pending === 0) this.closeBatch(job.batch);
  }

  /** A listener may get here again while being told something; the order holds. */
  private tell(batch: Batch): void {
    for (let report = batch.owed.shift(); report; report = batch.owed.shift()) report();
  }

  private closeBatch(batch: Batch): void {
    // Everything about the batch's files is said before it is said to be done.
    this.tell(batch);
    if (batch.closed || this.destroyed) return;

    batch.closed = true;
    this.render();
    emit(this.el, 'queuecomplete', {});
  }

  private emit<Name extends FileEvent>(
    name: Name,
    file: UploadFile,
    job: Job | null,
    extra: Extra<Name>,
  ): void {
    if (this.destroyed) return;

    const cancel = () => {
      if (job) this.cancel(job);
    };
    emit(this.el, name, { file, cancel, ...extra } as unknown as ShuboxEventDetails[Name]);
  }

  private publicUrl(url: string, endpoint: string): string {
    const { cdn } = this.options;

    return cdn ? `${cdn}/${objectPath(url, endpoint)}` : url;
  }

  private render(): void {
    if (this.destroyed) return;

    renderState(this.el, this.state(), this.progress());
  }

  private state(): ElementState {
    if (this.offline) return 'offline';
    if (this.hovering) return 'dragover';
    if (this.batch.pending > 0) return 'uploading';
    if (this.batch.failed) return 'error';

    return this.batch.succeeded ? 'success' : 'idle';
  }

  /** How much of the batch has been sent, by size, from 0 to 1. */
  private progress(): number {
    const files = this.batch.files.filter(
      (file) => file.status !== 'error' && file.status !== 'canceled',
    );
    if (files.length === 0) return 0;

    const size = files.reduce((sum, file) => sum + file.size, 0);
    if (size === 0) return files.reduce((sum, file) => sum + file.progress, 0) / files.length;

    return files.reduce((sum, file) => sum + file.size * file.progress, 0) / size;
  }
}

/**
 * The path of an uploaded object, without the bucket. S3 may answer with a
 * path-style URL (host/bucket/key) or a virtual-hosted one (bucket.host/key).
 */
function objectPath(url: string, endpoint: string): string {
  const [, , host = '', ...path] = url.split('/');
  // The endpoint Shubox signs is path-style, so it names the bucket.
  const [, , , bucket] = endpoint.split('/');
  // A key may start with the bucket's name, so the host has to be checked too.
  const pathStyle = path[0] === bucket && !host.startsWith(`${bucket}.`);

  return path.slice(pathStyle ? 1 : 0).join('/');
}

function browserIsOffline(options: ResolvedOptions): boolean {
  return options.offlineCheck && !navigator.onLine;
}

/** `given` itself, unless it is a Blob or is already being uploaded. */
function asFile(given: File): File {
  return given instanceof File && !inFlight.has(given) ? given : copyOf(given);
}

function copyOf(given: File): File {
  // 2.x also took a Blob, such as from a canvas, and named it like a pasted file.
  const source: Blob & Partial<Pick<File, 'name' | 'lastModified'>> = given;

  return new File([source], source.name || filenameFromFile({ name: '' }), {
    type: source.type,
    lastModified: source.lastModified,
  });
}

/** Clears what an upload records on a File. */
function reset(file: File): UploadFile {
  return Object.assign(file, {
    status: 'queued' as const,
    progress: 0,
    s3: undefined,
    s3url: undefined,
    width: undefined,
    height: undefined,
  });
}

function asShuboxError(error: unknown): ShuboxError {
  if (error instanceof ShuboxError) return error;

  const cause = error instanceof Error ? error : new Error(String(error));

  return new UploadError(cause.message, undefined, false, cause);
}

function explainSandbox(error: ShuboxError): void {
  if (!error.message.includes('Referring domain not permitted')) return;
  if (window.location.hostname !== 'localhost') return;

  console.log(
    'Shubox: testing on localhost needs your "Sandbox" key.\n' +
      'See https://dashboard.shubox.io/domains/sandbox',
  );
}
