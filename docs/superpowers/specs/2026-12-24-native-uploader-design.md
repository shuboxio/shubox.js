# Shubox 3.0: native uploader, no Dropzone

## Intent

Replace Dropzone with native browser APIs. Correctness and a clean design matter
more than preserving the current interface. Most current features keep working.
Apps target current Safari, Chrome and Firefox, mostly built with Vite and tested
with Vitest. They rarely show previews.

## Goals

- No runtime dependencies.
- Each matched element is independent: its own options, state and uploads.
- Upload state and progress are scriptable (events) and stylable (attributes).

## Non-goals (may be added later)

- Previews and thumbnails.
- Dropped folders, chunked or resumable uploads.

## Removed: all transforms

Shubox no longer supports transforming images or files, and nothing in the new
code should. This removes the `transforms`, `transformCallbacks` and
`transformName` options, variant URLs and polling, `TransformError`, and
`file.transform` / `file.transforms`. The completion call no longer sends
`transforms` or `transformName`, and ignores the `X-Shubox-API` header. There is
no client-side resizing either.

## Anti-goals

- Changing what is sent to the Shubox API or S3, beyond dropping transform fields.
- Shared mutable state between elements or files.
- Built-in CSS.

## Approaches

1. **Dropzone 6, smallest change.** Keeps its built-ins and our structure. Leaves
   the shared-state bugs and depends on reading handlers from a spare instance.
2. **Dropzone 6, restructured around events.** Cleaner, keeps previews, but keeps
   a large dependency that is mostly used for a file input and an XHR.
3. **Native (chosen).** Smallest and fully ours. We lose previews and have to
   handle drag, drop and queueing ourselves.

## Structure

- `Shubox`: public class. Finds elements and creates one `Uploader` for each.
- `Uploader`: one element. Owns its options, files, state and listeners.
- `input/`: drop, file picker and paste. Each only produces `File` objects.
- `upload/`: a queue (2 uploads at a time, per element) and the S3 XHR request.
- `api/`, `errors/`, `events/`: kept, taking explicit arguments
  instead of the `Shubox` instance.

One file goes: checked (type, size, count), queued, signed, sent to S3, then the
completion call, then success.

A file that reached S3 has succeeded. If the completion call still fails after its
retries, `shubox:success` fires and the form field is filled as usual, and the
failed call is also reported through `shubox:error` without changing the file's
or element's state. (Today neither happens.)

## Public interface

```ts
const shubox = new Shubox('.upload', options);
shubox.upload(file); // to the first matched element
shubox.destroy(); // removes listeners and inputs, aborts uploads
```

Removed: `Shubox.instances`, `shubox.element`, `shubox.callbacks`, and the
deprecated `s3urlTemplate` option.

**Options kept:** `key` (and `uuid`), `baseUrl`, `signatureUrl`, `uploadUrl`,
`acceptedFiles` (default `image/*`), `s3Key`, `cdn`, `extraParams`,
`successTemplate`, `uploadingTemplate`, `textBehavior`, `timeout`,
`retryAttempts`, `offlineCheck`.

**Settings formerly passed to Dropzone, rebuilt:** `clickable` (default true,
also accepts a selector or element), `capture`, `maxFiles`, `maxFilesize` (MB,
default 256, as today). Any other Dropzone setting stops working.

`maxFiles` limits one batch. (Today it counts every file accepted over the
element's life.) With `maxFiles: 1` the picker allows a single file.

**No callbacks.** Events are the only way to hear from Shubox. `addedfile`,
`sending`, `success`, `error`, `canceled`, `queuecomplete`, `removedfile` and
`onRetry` are no longer options.

**File object:** events carry the `File` as `detail.file`, with `s3`, `s3url`,
`width`, `height`, plus `status` and `progress`
(0 to 1). `width` and `height` matter to host apps. For images they are set by the
time `shubox:sending` fires, sent in the
completion call and available in templates. Read them by loading the file into an
`<img>` (which handles SVG and photo orientation), for images of any size (today
images over 10 MB get none). They are left unset if the browser cannot decode the
file.

**Errors:** `shubox:error` always carries a `ShuboxError` subclass, never a
string, in `detail.error`.
Rejected files give `ValidationError`; S3 failures give `UploadError` with
`statusCode`. Network failures, timeouts, 429 and 5xx retry with backoff; other
4xx and offline do not. `retryAttempts` (default 3) means retries after the first
try, for every request. This is a deliberate fix: today S3 network failures,
timeouts and most 5xx are not retried, and the other requests make 3 tries in
total.

Going offline aborts running and queued uploads and reports `OfflineError` for
each. (Today they are cancelled.)

## Styling and events

On the element: `data-shubox-state` (`idle`, `dragover`, `uploading`, `success`,
`error`, `offline`), `--shubox-progress` (0 to 1, weighted by bytes), and the
existing `data-shubox-progress` (0 to 100), `data-shubox-offline` and
`shubox-uploading` / `-success` / `-error` / `-offline` classes. `.dz-*` classes go.

With several files, state is chosen in this order: offline, dragover, uploading,
error (any file in the batch failed), success, idle. A batch starts when a file
is added while nothing is queued or uploading. `success` or `error` stays until
the next batch.

Each uploader dispatches its events on its own element, and they bubble. So an
app can listen on one element, or once on `document` and use `event.target`.

| Event                                                            | `detail`, besides `file` and `cancel()`            |
| ---------------------------------------------------------------- | -------------------------------------------------- |
| `shubox:added`                                                   |                                                    |
| `shubox:sending`                                                 | `formData`, `xhr`; fired before `file` is appended |
| `shubox:progress`                                                |                                                    |
| `shubox:success`                                                 |                                                    |
| `shubox:error`                                                   | `error`                                            |
| `shubox:canceled`                                                |                                                    |
| `shubox:timeout`                                                 | `timeout`                                          |
| `shubox:retry:start`, `shubox:retry:attempt`, `shubox:recovered` | as today                                           |
| `shubox:queuecomplete`                                           | no file; once per batch, when every file has ended |

The package types these on `HTMLElementEventMap`, so `detail` is typed in
`addEventListener`. Listeners are not awaited, and one that throws does not stop
the upload.

## Behaviour to preserve

- The signature and completion requests send the same fields as today, except the
  transform ones above.
- The S3 POST sends the signature fields, then `file` last.
- Form elements: templates, `replace` / `append` / `insertAtCursor`, and cursor
  placement work as today. Clicking them opens the picker unless `clickable`
  says otherwise.
- Pasting files into the element uploads them; nameless files get a
  `paste-<date>` name.
- Offline: the element is disabled; `upload()` and paste fire `shubox:error` with
  an `OfflineError`.
- Both builds (ES and script tag), named error exports.

## Testing and release

1. On a `native-uploader` branch, first write behaviour tests against today's
   library through its public surface, with `fetch` and XHR faked, including the
   exact request fields.
2. Build the new code until those tests pass, changing a test only where this
   document changes behaviour (retries, `maxFiles`, offline,
   errors always being objects, events in place of callbacks, no transforms,
   success when the completion call fails).
3. Check real uploads, drop, paste, retry and offline in Chrome, Safari, Firefox.
4. Rewrite the README's Dropzone sections, add a 3.0 migration section and a
   changelog entry, and update the demos.

## Left to the builder

Internal names and file layout within the structure above, and test helpers.
