# Shubox.js Changes

## 3.0.2

### Fixed

- **`cdn` with a `bucketname.s3.amazonaws.com` URL** - the first folder of the object's path is no longer dropped. If you worked around this, for example by adding that folder to your CDN's origin path, remove the workaround: URLs now include the folder.
- **`require('shubox')`** - returns the class, with the errors attached, instead of an empty object.
- **TypeScript with `node16` or `nodenext`** - the named error classes and typed events are found, and CommonJS apps get types that match what `require('shubox')` gives.

### Removed

- **`bucket` in the completion request** - it was always `localhost-4100`, and Shubox takes the bucket from your key.

## 3.0.1

### Fixed

- **Shared `clickable` selector** - a button opens the dialog of the element nearest to it, instead of every matched element's.
- **Mistakes in `clickable`** - an invalid selector no longer leaves elements attached, and a selector matching nothing logs a warning.
- **`destroy()` mid-upload** - the `uploadingTemplate` text no longer stays in the field.
- **`upload()` after `destroy()`** - throws instead of doing nothing.
- **Starting an upload from a listener** - the previous files' events all fire before its `queuecomplete` and the next upload's `added`.
- **Refusing a file again** - a `File` uploaded earlier keeps its `s3url`.
- **Several files into a textarea** - the uploading text appears in the order the files were picked.

## 3.0.0

Dropzone is gone: Shubox now uses the browser's own APIs and has no dependencies. See "Migrating from 2.x" in the README.

### Added

- **Events** - `shubox:added`, `sending`, `progress`, `success`, `canceled` and `queuecomplete`, alongside the existing error and retry events. Each has `detail.cancel()`, and they are typed in `addEventListener`.
- **State for styling** - `data-shubox-state` and the `--shubox-progress` CSS variable on each element.
- **`shubox.destroy()`** - removes everything Shubox added and aborts uploads.
- **Types** - `ShuboxUserOptions`, `UploadFile`, `UploadStatus` and the event types are exported.
- **Warning for removed options** - passing a 2.x callback or transform option logs what is being ignored.

### Changed

- **Events replace callbacks.** `detail.error` is always a `ShuboxError`.
- **Independent elements** - each matched element has its own options, state and uploads.
- **Completion failure** - a file that reached S3 is a success; a failed completion call is then reported through `shubox:error`.
- **Retries** - network failures, timeouts, 429 and 5xx are retried for every request, `retryAttempts` times after the first try.
- **`maxFiles`** limits one batch.
- **Upload timeout** - measures time with nothing sent, not the whole upload, so large files on slow connections finish.
- **Offline** fails unfinished uploads with `OfflineError`.
- **`data-shubox-progress`** is a whole number.
- **Image size** - `width` and `height` are set before the upload starts, for images of any size.

### Removed

- **Dropzone**, and with it its options, `.dz-*` classes, previews and dropped folders.
- **Transforms** - `transforms`, `transformCallbacks`, `transformName` and `TransformError`.
- **Callback options** - `addedfile`, `sending`, `success`, `error`, `canceled`, `queuecomplete`, `removedfile` and `onRetry`.
- **`Shubox.instances`, `shubox.element`, `shubox.callbacks`** and the deprecated `s3urlTemplate`.
- **Legacy browser code** - the Internet Explorer and pre-Chromium Edge paths.

### Fixed

- **Shared state between elements** - uploading to one element no longer styles another.
- **`insertAtCursor`** without an `uploadingTemplate` inserts at the cursor, not at the start.
- **Templates** fill every occurrence of a placeholder, and no longer write `undefined`.
- **S3 retries** happen for network failures, timeouts and 5xx.

## 2.1.0

### Added

- **Error class exports** - `import Shubox, { OfflineError } from 'shubox'` now works, as documented. With a `<script>` tag, use `Shubox.OfflineError`.

### Fixed

- **Offline uploads silently dropped** - Uploading while offline now calls the `error` callback with an `OfflineError` straight away. Previously the callback was never called.

## 2.0.1

### Fixed

- **Vitest import** - `import Shubox from 'shubox'` no longer resolves to `undefined`. Added an `exports` field to `package.json`.
- **Missing types** - Type declarations are now found by TypeScript.
- **Type dependencies** - `@types/dropzone` is now installed with the library, and the types no longer require Node's type definitions.

### Changed

- **Package paths** - Because of the new `exports` field, only `shubox` itself can be imported. Deep imports such as `shubox/dist/shubox.umd.js` no longer resolve.
- **Tooling** - Updated development dependencies (including TypeScript 6) to clear `npm audit` warnings.

## 2.0.0

### Added

- **7-module architecture** - Reorganized into core, api, dom, errors, events, transforms, and utils modules.
- **Specialized modules** - ShuboxConfig, ShuboxDomRenderer, ShuboxApiClient, ShuboxErrorHandler, ShuboxResourceManager, ShuboxTransformManager.
- **Typed error system** - Error classes (NetworkError, TimeoutError, OfflineError, UploadError, TransformError) with error codes.
- **Custom events** - Lifecycle events for error, timeout, retry, and recovery monitoring.
- **Automatic retry** - Network failures retry with exponential backoff, configurable via retryAttempts.
- **Offline detection** - Auto-detects offline state and disables/re-enables uploads accordingly.
- **Template variables** - Form values support {{name}}, {{s3url}}, {{size}} interpolation.

### Changed

- **Source organization** - Moved from flat to modular structure following TypeScript conventions.
- **ShuboxCallbacks** - Refactored to coordinate modules via dependency injection.
- **Error callback** - Now receives typed Error objects instead of strings.
- **Import paths** - Updated all files to new module structure.
- **Form updates** - Support replace, append, and insertAtCursor behaviors with templates.

### Removed

- **Flat file structure** - Replaced with modular subdirectories.
- **Inline error handling** - Delegated to ShuboxErrorHandler.
- **Private callback helpers** - Moved to specialized modules.

### Fixed

- **Uploading template bug** - uploadingTemplate now properly replaced by successTemplate.
- **Async test errors** - Fixed unhandled promise rejections.
- **Type safety** - Fixed callback types and removed unsafe assertions.
- **Memory leaks** - Added cleanup for retry timeouts and CSS classes.

## v1.1.0

## v0.5.2

- Lock Dropzone to 5.7.1.

## v0.5.1

- Add method to directly upload generated file objects. See [README](https://github.com/shuboxio/shubox.js#uploading-a-file-directly-from-javascript).
- Lock Dropzone to 5.5.1.
- Turn off the camera's streams when finished recording in addition to explicitly stopping the camera.

## v0.5.0

- Update README.md with information regarding new string interpolation capabilities in the `s3Key` option.
- Add this file - CHANGES.md - for clearer visibility into the new things delivered to the library.
- Update list of codecs supported for the MediaRecorder options so that Firefox now works. Now using `video/webm;codecs="vp8,opus"` for FF.
- Refactor video events to accommodate Safari. Use the `onstop` event on the MediaRecorder object, since Safari does not have access to the recorded chunks until that event in the lifecycle is fired.
- Fix bug with `uploadingTemplate` value not being replaced by the final `successTemplate`
