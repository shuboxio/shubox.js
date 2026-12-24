# Native Uploader (Shubox 3.0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Dropzone with native browser APIs, with events instead of callbacks and no transforms.

**Architecture:** `Shubox` creates one independent `Uploader` per matched element. Small modules (input, files, api, dom) are built and tested beside the old code, then Task 8 switches over and deletes the old code.

**Tech Stack:** TypeScript 6, Vite 7, Vitest 4 with jsdom. No runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-12-24-native-uploader-design.md`

## Global Constraints

- Current Safari, Chrome and Firefox only.
- No runtime dependencies when done; no built-in CSS.
- Nothing about transforming images or files.
- No callback options. Events only.
- No shared mutable state between elements or files.
- API and S3 requests carry the same fields as 2.1.0, except `transforms` and `transformName`. S3 POST sends `file` last.
- Defaults: `acceptedFiles: 'image/*'`, `maxFilesize: 256` (MB = 1024×1024), `retryAttempts: 3` (retries after the first try), upload timeout 60000 ms, API timeout 30000 ms (`timeout` overrides both), 2 parallel uploads per element, `textBehavior: 'replace'`, `successTemplate: '{{s3url}}'`.
- Both builds (ES and script tag) with named error exports. Branch `native-uploader`. No version bump.
- Every task ends with `npx vitest run` and `npx tsc` passing, then a commit.

## Behaviour decisions beyond the spec

- Templates replace every occurrence of a placeholder (today: the first). Unknown values render as ''.
- The form field is only touched during upload when `uploadingTemplate` is set (today an empty template clears the field).
- A click anywhere in the element opens the picker, except on `a, button, input, label, select, textarea` descendants (today: only the element itself).
- `s3Key` unset is still sent as the string `undefined`, as today. Do not "fix" it here.

## Review Focus

- Dragging selected text (not files) over a textarea: native text drop must still work. (Task 6)
- A filename containing `$&` or `{{s3url}}`: inserted literally. (Task 5)
- Picking the same file twice in a row: uploads both times. (Task 6)
- `destroy()` during an upload: no later events or form writes. (Task 8)
- `new Shubox` twice on one element: throws `Error('Shubox already attached.')`. (Task 8)

---

### Task 1: Contract tests against 2.1.0

**Files:** Create `tests/support/network.ts`, `tests/contract/contract.test.ts`

**Interfaces — Produces:**
`fakeNetwork(options?: { s3Status?: number[]; completeStatus?: number[] }): { calls: Call[]; settle(): Promise<void>; restore(): void }`, where `Call = { kind: 'signature' | 's3' | 'complete'; url: string; headers: Record<string,string>; fields: [string, string][] }` (a File value is recorded as `file:<name>`). It stubs `fetch` (signature, complete) and `XMLHttpRequest` (s3; fires `upload.onprogress`, `onprogress`, `onload`). Signature reply: `{ aws_endpoint: 'https://s3.test/bucket', key: 'abc/a.txt', policy: 'p' }`. S3 reply body: `<PostResponse><Location>https://s3.test/bucket/abc%2Fa.txt</Location></PostResponse>`, status 201.

- [ ] **Step 1:** `git switch -c native-uploader`; commit the spec and this plan.
- [ ] **Step 2:** Write tests using only `new Shubox(selector, options)`, `upload(file)`, the DOM and `fakeNetwork`, with `acceptedFiles: 'text/plain'` and a file `new File(['hi'], 'a b.txt', { type: 'text/plain' })`:
  - `signature request fields`: `file[name]=a_b.txt`, `file[size]=2`, `file[type]=text/plain`, `key=k`, `s3Key=undefined`; header `X-Shubox-Client` present.
  - `S3 POST sends signature fields then file last`.
  - `completion request fields`: `bucket=localhost-4100`, `extraParams[userId]=7`, `file[name]`, `file[s3Path]=abc/a.txt`, `file[s3Url]=https://s3.test/bucket/abc/a.txt`, `file[size]`, `file[type]`, `file[lastModified]`, `key=k`.
  - `textarea gets successTemplate` for `replace`, `append`, `insertAtCursor`; with `uploadingTemplate` the placeholder is replaced.
  - `cdn replaces the bucket origin`; `element gets shubox-success`.
- [ ] **Step 3:** Run `npx vitest run tests/contract`. Expected: PASS against the current code. A failure means the test is wrong about today.
- [ ] **Step 4:** Commit `test: pin wire requests and form behaviour`.

### Task 2: File checks

**Files:** Create `src/shubox/files/accept.ts`, `dimensions.ts`; Test `tests/files/accept.test.ts`, `dimensions.test.ts`

**Interfaces — Produces:**
`rejectReason(file: File, rules: { acceptedFiles: string; maxFilesize: number; maxFiles?: number }, acceptedInBatch: number): string | null`
`readDimensions(file: File): Promise<{ width?: number; height?: number }>`

- [ ] **Step 1:** Tests: accepts `image/png` for `image/*`; accepts `A.PSD` for `.psd`; rejects `text/plain` with `"You can't upload files of this type."`; rejects 2 MB with `maxFilesize: 1` (`'File is too big.'`); rejects when `acceptedInBatch >= maxFiles` (`'You can not upload any more files.'`). Dimensions, with a stubbed `Image`: image resolves `naturalWidth/Height`; decode error resolves `{}`; non-`image/*` resolves `{}` without creating an `Image`; object URL revoked in every case.
- [ ] **Step 2:** Run, expect FAIL. **Step 3:** Implement. **Step 4:** Run, expect PASS. **Step 5:** Commit.

### Task 3: Errors, retry and S3 request

**Files:** Create `src/shubox/api/retry.ts`, `s3.ts`; Modify `src/shubox/errors/ShuboxError.ts` (no removals yet); Test `tests/api/retry.test.ts`, `s3.test.ts`

**Interfaces — Produces:**
`isRetryable(error: ShuboxError): boolean` — `NetworkError`, `TimeoutError`, or status 429 / ≥500.
`withRetry<T>(run: () => Promise<T>, opts: { retries: number; signal: AbortSignal; onRetry?: (attempt: number, delayMs: number, error: ShuboxError) => void }): Promise<T>` — delay `2^(attempt-1) * 1000`; abort rejects with `signal.reason` and clears the timer.
`postToS3(url: string, fields: Record<string,string>, file: File, opts: { timeout: number; signal: AbortSignal; beforeSend?: (formData: FormData, xhr: XMLHttpRequest) => void; onProgress?: (fraction: number) => void }): Promise<string>` — resolves the parsed `<Location>` (`%2F`→`/`, `%2B`→`%20`). `beforeSend` runs after `fields`, before `file` is appended.

- [ ] **Step 1:** Tests: `withRetry` with `retries: 3` calls 4 times for 503, once for 403 and for `OfflineError`; delays 1000, 2000, 4000; abort during backoff stops. `postToS3`: status 0 → `NetworkError`; timeout → `TimeoutError`; 403 → `UploadError` with `statusCode === 403`; progress 0.5 reported; abort calls `xhr.abort()`; a field added in `beforeSend` precedes `file`.
- [ ] **Steps 2–5:** FAIL, implement, PASS, commit.

### Task 4: Signature and completion calls

**Files:** Create `src/shubox/api/signature.ts`, `complete.ts`; Test `tests/api/signature.test.ts`, `complete.test.ts`

**Interfaces — Consumes:** `withRetry`, `objectToFormData`, `filenameFromFile`.
**Produces:**
`fetchSignature(cfg: ApiConfig, file: File, opts: { signal: AbortSignal; onRetry?; }): Promise<SignatureResponse>`
`notifyComplete(cfg: ApiConfig, file: UploadFile, opts: { signal: AbortSignal }): Promise<void>`
`ApiConfig = { signatureUrl; uploadUrl; key; version: string; s3Key?: string; extraParams: ExtraParams; timeout: number; retries: number }`
`UploadFile = File & { s3?: string; s3url?: string; width?: number; height?: number; status: 'queued'|'uploading'|'success'|'error'|'canceled'; progress: number }` (in `src/shubox/core/types.ts`, added alongside the old types)

- [ ] **Step 1:** Tests: fields exactly as Task 1 lists (no `transforms`, no `transformName`); 4xx signature → `SignatureError`; `{ error: 'Referring domain not permitted' }` reply → `SignatureError` with that message; 500 then 200 succeeds with one `onRetry`; `notifyComplete` rejects with a `ShuboxError` after retries; a file with empty name is sent as `paste-…` without assigning `file.name`.
- [ ] **Steps 2–5:** FAIL, implement, PASS, commit.

### Task 5: Element state and form values

**Files:** Create `src/shubox/dom/state.ts`, `formValue.ts`; Test `tests/dom/state.test.ts`, `formValue.test.ts`

**Interfaces — Produces:**
`renderState(el: HTMLElement, state: 'idle'|'dragover'|'uploading'|'success'|'error'|'offline', progress: number): void` and `clearState(el)` — sets `data-shubox-state`, `--shubox-progress` (0–1), `data-shubox-progress` (0–100 integer, removed when idle), `data-shubox-offline`, and exactly one of `shubox-uploading|success|error|offline`.
`interpolate(template: string, file: UploadFile): string` — keys `height,width,name,s3,s3url,size,type`.
`createFormWriter(el: HTMLElement, opts: { successTemplate: string; uploadingTemplate: string; textBehavior: 'replace'|'append'|'insertAtCursor' }): { uploading(file: UploadFile): void; succeeded(file: UploadFile): void }` — a no-op unless `el` is an input or textarea.

- [ ] **Step 1:** Tests: each state's attributes and classes; `interpolate` replaces both of two `{{name}}`; a name of `$&{{s3url}}.png` appears literally; replace / append / insertAtCursor (textarea only; an input replaces); the exact inserted placeholder is what gets replaced, per file, with two files in flight; no write during upload without `uploadingTemplate`; cursor ends after the inserted text.
- [ ] **Steps 2–5:** FAIL, implement (function replacers; `insertAtCursor` reused), PASS, commit.

### Task 6: Input sources

**Files:** Create `src/shubox/input/drop.ts`, `picker.ts`, `paste.ts`; Test `tests/input/input.test.ts`

**Interfaces — Produces:** each takes `signal: AbortSignal` for teardown and `onFiles: (files: File[]) => void`.
`attachDrop(el, { onFiles, onHover(over: boolean), signal })`
`attachPicker(el, { onFiles, signal, accept: string, multiple: boolean, capture?: string, clickable: boolean | string | HTMLElement })`
`attachPaste(el, { onFiles, signal })`

- [ ] **Step 1:** Tests: drop with files calls `preventDefault` and `onFiles`; `dragover`/`drop` with `dataTransfer.types` lacking `'Files'` is not prevented; entering a child then leaving it keeps hover true; click on element opens the input, click on a nested `button` does not; `clickable: false` or `null` never opens; selector `clickable` works; input value reset after `change`; abort removes listeners and the input element; paste of two files yields both, paste of text is untouched.
- [ ] **Steps 2–5:** FAIL, implement (hidden input appended to `document.body`), PASS, commit.

### Task 7: Uploader

**Files:** Create `src/shubox/core/Uploader.ts`, `options.ts`, `src/shubox/events.ts`; Test `tests/core/uploader.test.ts`, `events.test.ts`

**Interfaces — Consumes:** Tasks 2–6 exactly as above.
**Produces:**
`resolveOptions(user: ShuboxUserOptions): ResolvedOptions`
`new Uploader(el: HTMLElement, options: ResolvedOptions)` with `add(file: File): void`, `setOffline(offline: boolean): void`, `destroy(): void`
Events per the spec table, all `bubbles: true`, dispatched on `el`; `detail` is `{ file, cancel() }` plus the listed extras. `HTMLElementEventMap` is augmented for each.

Per file: check → `added` → queue → signature → dimensions (awaited before S3) → form `uploading` → S3 (`sending` from `beforeSend`) → completion → `status='success'` → form `succeeded` → `shubox:success` → if completion failed, `shubox:error` without changing status. Batch and element state per spec.

- [ ] **Step 1:** Tests: event order `added, sending, progress, success, queuecomplete`; `width`/`height` set at `sending` and in the completion fields; `formData.append` in `sending` reaches S3 before `file`; `detail.cancel()` → `canceled`, no `success`, state `idle`; 3 files never more than 2 S3 requests at once; `maxFiles: 1` accepts one of two, then accepts again in the next batch; rejected file → `error` with `ValidationError`, state `error`; 503 → `retry:start`, `retry:attempt`, `recovered`; completion failure → `success` then `error`, state `success`; a listener that throws does not stop the upload; offline aborts and reports `OfflineError` per unfinished file, `add` while offline does the same; progress is weighted by bytes; a listener on `document` gets `event.target === el` for two uploaders.
- [ ] **Steps 2–5:** FAIL, implement, PASS, commit.

### Task 8: Switch over and delete the old code

**Files:**

- Create: `src/shubox/core/Shubox.ts` (rewrite), `tests/core/shubox.test.ts`
- Modify: `src/shubox.ts`, `src/shubox/index.ts`, `core/types.ts`, `errors/`, `package.json` (no `dependencies`; `npm uninstall dropzone @types/dropzone`), `bin/check-package.js`, `vite.config.mts` if needed
- Delete: `core/ShuboxCallbacks.ts`, `ShuboxOptions.ts`, `api/ApiClient.ts`, `fetchWithRetry.ts`, `uploadCompleteEvent.ts`, `transforms/`, `dom/DomRenderer.ts`, `ResourceManager.ts`, `errors/ErrorHandler.ts`, `events/`, `utils/config.ts`, `TransformError`, and every old test of a deleted module or of `Shubox.instances`/callbacks. Keep `errors`, `objectToFormData`, `filenameFromFile`, `insert_at_cursor` tests (minus transform cases).

**Interfaces — Produces:** `new Shubox(selector = '.shubox', options = {})`, `upload(file: File): void` (first element), `destroy(): void`; public `key, baseUrl, signatureUrl, uploadUrl, version`. `offlineCheck !== false` adds `online`/`offline` window listeners.

- [ ] **Step 1:** Tests: one uploader per match, independent (a class change on one leaves the other); second attach throws `'Shubox already attached.'`; `destroy()` mid-upload gives no further events or form writes, removes classes, attributes and file inputs, and allows re-attach; window offline/online reaches every uploader; `offlineCheck: false` adds no listeners; `uuid` still aliases `key`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement and delete.
- [ ] **Step 4:** In `tests/contract`, change only what the spec changes. Run all; expect PASS.
- [ ] **Step 5:** Update `bin/check-package.js`: drop the `dropzone` link; the error test listens for `shubox:error` offline; remove `TransformError` from `types.ts` there; add a typed `addEventListener('shubox:success', (e) => e.detail.file.s3url)` line. Run `npm run test:package`; expect PASS for both checks and no `dropzone` in `dist/`.
- [ ] **Step 6:** Commit.

### Task 9: Docs, demos and browser check

**Files:** `README.md`, `CHANGES.md`, `demo/javascript/demo.js`, `demo/*.html`, `demo/css/demos.css`, `demo/partials/head.tmpl`; delete `demo/await_generation.html`

- [ ] **Step 1:** README: remove Dropzone, callback and transform sections; document options, events, states, styling; add "Migrating from 2.x" covering every removal and behaviour change in the spec and above.
- [ ] **Step 2:** `CHANGES.md`: `## 3.0.0` with Added / Changed / Removed / Fixed.
- [ ] **Step 3:** Demos on events and `data-shubox-state` styling; remove `.dz-*` CSS.
- [ ] **Step 4:** `npm run build && npm run lint && npm audit` all clean of errors.
- [ ] **Step 5:** `npm run dev`; in Chrome with the sandbox key: picker, drop, paste, two files at once, textarea templates, offline, a forced retry. Hand the same list to the user for Safari and Firefox.
- [ ] **Step 6:** Commit.
