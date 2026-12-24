<p width="100%" bgcolor="#f9f2ff" align="center">
  <img src="https://shubox.io/assets/blog/shubox.svg" width="150" height="150">
</p>

<p align="center"g>
  <br>
  <a href="https://www.npmjs.com/package/shubox"><img src="https://img.shields.io/npm/v/shubox.svg?style=flat" alt="npm"></a>
  <a href="https://www.npmjs.com/package/shubox"><img src="https://img.shields.io/npm/dt/shubox.svg" alt="downloads" ></a><br>
</p>

# Shubox

> Simple. Fast. _Customizable._
> Upload images from your web app directly to Amazon S3.

## What does this do?

The Shubox mission is to take the tedium and boilerplate out of the web-based
file storage story. After creating your Shubox account,
and setting our js library up on your website(s), you will be able to:

- Upload to S3, "the internet's ftp server", **_directly_ from the web browser**.
- Using front-end technologies you are comfortable with, **Javascript and
  CSS**, you can create the user experience YOU want using our Javascript
  library. We have [some demos at Codepen](https://codepen.io/shubox/) (written for 2.x)!

## Why?

Quite frankly I was tired of setting up the file attachment library du jour
that was uploading files to an app server **then** to S3. It was slow, it
hogged compute resources, it was repetitive and rote. In addition to that, the
solutions that existed that did this sort of thing were ugly, hamfisted, and
didn't provide for ways to customize the user experience that I wanted. I built
Shubox so that I had some way to quickly and elegantly build the file upload
processes that lived in my mind's eye.

## Huh?

Visit [shubox.io](https://shubox.io) to learn more. Contact the Shubox team
directly via [email](mailto://team@shubox.io), or the "Send a Message" chat box
on bottom right of the Shubox website (thanks
[smallchat](https://small.chat/)!).

Follow [@shuboxio](https://twitter.com/shuboxio) on Twitter for important
announcements, or the occasional pithy tweet.

---

# Table of Contents

- [Installation](#installation)
  - [Using the "Sandbox"](#using-the-sandbox)
  - [Signing Up](#sign-up-for-an-account)
  - [Download the Library](#download-the-library)
  - [Your First Shubox Code](#initialize-your-shubox-object)
- [Set Up Your Own S3 Bucket](#set-up-your-own-s3-bucket)
- [Examples &amp; Ideas](#examples--ideas)
- [Library Documentation](#library-documentation)
  - [The Shubox Object](#the-shubox-object)
  - [Options](#options)
  - [Events](#events)
  - [The File Object](#the-file-object)
  - [States and Styling](#states-and-styling)
  - [Errors, Retries and Offline](#errors-retries-and-offline)
  - [Form Elements](#form-elements)
- [Migrating from 2.x](#migrating-from-2x)
- [Development Notes](#development-notes)
- [Code of Conduct](#code-of-conduct)

---

# Installation

## Using the "Sandbox"

To get things working as fast as possible we'll operate under the understanding
that we'll use a **sandbox** bucket that we've already set up. It's an
ephemeral S3 bucket with limitations that you can use to upload and test
against.

## Sign up for an account

There's a lot under the hood (bucket setup, signatures, CORS policies) that
needs to happen in order to get things working just right. We handle all of
that stuff via the Shubox service.

1. [Sign up for an account at Shubox](https://dashboard.shubox.io/sign_up)
2. [Obtain your "Sandbox" key from the Shubox dashboard.](https://dashboard.shubox.io/v2/sandbox.txt).
   You'll need this for your Javascript code when you initialize your first Shubox object.

## Download the Library

### With Yarn or Npm

You can use npm or yarn to install the library from npm:

```sh
$ npm install shubox
$ yarn add shubox
```

Require the Shubox library in your JS, via ES module:

```javascript
import Shubox from 'shubox';
```

Or from CommonJS:

```javascript
const Shubox = require('shubox');
```

TypeScript type declarations are included, including the types of the events.

### Or via the UMD module (IIFE)

Download and embed the shubox js file directly in your html

```sh
$ curl -L https://unpkg.com/shubox@3 -o public/shubox.umd.js
```

In your HTML:

```
<script src="shubox.umd.js"></script>
```

Shubox has no dependencies. It targets current versions of Chrome, Firefox and
Safari (17.4 or newer).

## Initialize your Shubox object

For this (very contrived) example let's say you want your users to upload an
avatar or profile photo. You have an HTML element with the ID `"#avatar"`.
And your provided sandbox key is `"abcde-qwerty-12345`.

```javascript
new Shubox('#avatar', { key: 'abcde-qwerty-12345' });
```

That's it! When you click that element you will see a file dialog pop up where
you can select your image. You can also drop a file onto it, or paste one into
it. Once that image is selected it will be uploaded to the sandbox S3 bucket.
Your code works! Sure, it uploads to a temporary S3 bucket, but the code works!
(More info soon on how to set up your own bucket)

# Set Up Your Own S3 Bucket

Instructions coming soon!

# Examples & Ideas

Between the common and not-so-common use-cases, we've gathered some up and will
be adding to them down below for the times you might be looking for a quick
copypasta, or ideas as to what you could do with the Shubox library.

_NOTE:_ All of the following are in ES6 syntax and assume that you have already
installed the shubox script into your JS bundle, or have embedded and executed
the standalone shubox.umd.js script.

## Upload an "Avatar" and insert it into your element

```html
<div id="avatar"></div>
```

```javascript
new Shubox('#avatar', { key: shuboxKey, maxFiles: 1 });

document.getElementById('avatar').addEventListener('shubox:success', (event) => {
  const img = new Image();
  img.src = event.detail.file.s3url;
  event.target.replaceChildren(img);
});
```

![](https://shubox.io/images/README/shubox_demo_avatar.gif)

## Upload several files and show their progress

```html
<div id="photos">Drop photos here</div>
<ul id="photo-list"></ul>
```

```javascript
new Shubox('#photos', { key: shuboxKey });

const photos = document.getElementById('photos');
const rows = new Map();

// Rejected files are never `added`, so make rows as they are needed.
const row = (file) => {
  if (!rows.has(file)) {
    rows.set(file, document.getElementById('photo-list').appendChild(document.createElement('li')));
  }
  return rows.get(file);
};

photos.addEventListener('shubox:added', ({ detail: { file, cancel } }) => {
  row(file).textContent = `${file.name}: waiting (click to cancel)`;
  row(file).addEventListener('click', cancel);
});
photos.addEventListener('shubox:progress', ({ detail: { file } }) => {
  row(file).textContent = `${file.name}: ${Math.round(file.progress * 100)}%`;
});
photos.addEventListener('shubox:success', ({ detail: { file } }) => {
  row(file).textContent = `${file.name}: ${file.s3url}`;
});
photos.addEventListener('shubox:error', ({ detail: { file, error } }) => {
  row(file).textContent = `${file.name}: ${error.message}`;
});
photos.addEventListener('shubox:canceled', ({ detail: { file } }) => row(file).remove());
```

## Mimicing the GitHub file upload user experience

```html
<textarea
  placeholder="Leave a comment or drag and drop some images."
  id="shubox--textarea"
></textarea>

<div id="shubox--click-to-upload">
  Attach files by dragging &amp; dropping, <strong>selecting them</strong>, or pasting from the
  clipboard.
</div>
```

```javascript
new Shubox('#shubox--textarea', {
  key: shuboxKey,

  // clicking the element matching the `clickable` selector opens the file dialog
  clickable: '#shubox--click-to-upload',

  // Once the file starts uploading the string in `uploadingTemplate` will be
  // interpolated with the file's name and added to the textarea
  uploadingTemplate: '![Uploading {{name}}...]()\n',

  // Once the upload completes it is replaced with `successTemplate`
  successTemplate: '![{{name}}]({{s3url}})\n',

  textBehavior: 'append',
});
```

![](https://shubox.io/images/README/shubox_demo_github_form.gif)

## Add the final S3 url to the location of the cursor in a textarea

```html
<textarea id="shubox--textarea--cursor">Click to place cursor and drop a file.</textarea>
```

```javascript
new Shubox('#shubox--textarea--cursor', {
  key: shuboxKey,
  // typing in the textarea shouldn't open the file dialog
  clickable: false,
  textBehavior: 'insertAtCursor',
  successTemplate: ' {{s3url}} ',
});
```

![](https://shubox.io/images/README/shubox_demo_insert_at_cursor.gif)

## Replace all text in input/textarea with S3 URL

```javascript
new Shubox('#shubox--textarea--replace', {
  key: shuboxKey,
  clickable: false,
  successTemplate: 'Replaced with: {{s3url}} ',
  textBehavior: 'replace', // the default
});
```

![](https://shubox.io/images/README/shubox_demo_replace_text.gif)

## Append S3 URL at the tail end of input/textarea

```javascript
new Shubox('#shubox--textarea--append', {
  key: shuboxKey,
  clickable: false,
  successTemplate: ' See? Told you. Right after --> {{s3url}}',
  textBehavior: 'append',
});
```

![](https://shubox.io/images/README/shubox_demo_append_after.gif)

## Uploading a file directly from javascript

There are some cases where you might have a file object programmatically
generated for you and all you want to do is upload it to S3 yourself.

```javascript
const shubox = new Shubox('#element', { key: shuboxKey });
const file = new File(['contents'], 'file.png', { type: 'image/png' });

shubox.upload(file);
```

# Library Documentation

## The Shubox Object

```javascript
const shubox = new Shubox(selector, options); // selector defaults to '.shubox'
```

Every element matching `selector` gets its own, independent uploader. Creating a
second Shubox on an element that already has one throws
`Shubox already attached.`

- `shubox.upload(file)` uploads a `File` through the first matched element. It
  throws if no element matched, or after `destroy()`.
- `shubox.destroy()` aborts uploads and removes listeners, file inputs, classes
  and attributes. Call it when the element goes away, for example when a
  component unmounts. A file that has already reached S3 is still reported to
  Shubox. Any `uploadingTemplate` text left in a form field is removed, or
  replaced by the link if the file is already in S3.
- `shubox.key`, `shubox.baseUrl`, `shubox.signatureUrl`, `shubox.uploadUrl` and
  `shubox.version` are readable.

## Options

| Option                                 | Default                 |                                                                                                                                                                                           |
| -------------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `key`                                  |                         | Your Shubox key. `uuid` is an older name for it.                                                                                                                                          |
| `acceptedFiles`                        | `'image/*'`             | MIME types, `type/*` wildcards and `.extensions`, comma separated. `null` allows any file.                                                                                                |
| `maxFilesize`                          | `256`                   | Largest file, in MB (1024 × 1024 bytes).                                                                                                                                                  |
| `maxFiles`                             | no limit                | Most files in one batch. `1` makes the file dialog single-select.                                                                                                                         |
| `clickable`                            | `true`                  | What opens the file dialog: the element (`true`), a selector or element, or nothing (`false`). Clicks on links, buttons and form controls inside the element are left to them. See below. |
| `capture`                              |                         | Passed to the file input, for example `'user'` for the front camera.                                                                                                                      |
| `successTemplate`                      | `'{{s3url}}'`           | See [Form Elements](#form-elements).                                                                                                                                                      |
| `uploadingTemplate`                    | `''`                    | See [Form Elements](#form-elements).                                                                                                                                                      |
| `textBehavior`                         | `'replace'`             | `'replace'`, `'append'` or `'insertAtCursor'`.                                                                                                                                            |
| `extraParams`                          | `{}`                    | Sent with each upload to your webhook.                                                                                                                                                    |
| `s3Key`                                |                         | The key to store the file under. See below.                                                                                                                                               |
| `cdn`                                  |                         | Replaces the bucket's address in `file.s3url`.                                                                                                                                            |
| `retryAttempts`                        | `3`                     | Tries after the first one, for every request.                                                                                                                                             |
| `timeout`                              |                         | Milliseconds. An upload gives up after this long with nothing sent (default 60000), a call to Shubox after this long in all (default 30000).                                              |
| `offlineCheck`                         | `true`                  | Notice when the browser goes offline.                                                                                                                                                     |
| `baseUrl`, `signatureUrl`, `uploadUrl` | `https://api.shubox.io` | For pointing at another Shubox server.                                                                                                                                                    |

When `clickable` is a selector or element and Shubox has several elements, each
thing clicked opens the dialog for one of them: the one that shares the closest
container with it and, if several do, the one just before it. So a button next to
each element opens that element's dialog.

### `cdn`

CDN's are ubiquitous and almost a requirement these days. To put newly uploaded
files behind a CDN, or a hostname that lives between a web browser and the S3
bucket, use the `cdn` option.

```javascript
cdn: 'https://cdn.example.com';
```

It replaces the bucket's address, whether S3 gives that as
`https://s3.amazonaws.com/bucketname` or `https://bucketname.s3.amazonaws.com`.
The rest of the object's path is kept.

### `s3Key`

(**NOTE:** the `s3Key` option is not permitted when using the
[sandbox](#using-the-sandbox))

Do you want any/all files uploaded through one of your Shubox uploaders to have
an _exact_ S3 key? The default behavior is for Shubox to send files up to your
bucket with the key `/[random string]/filename.ext` so that you will not
overwrite previously uploaded files.

Setting the s3Key would be useful if you know that you are not risking an
overwrite unless you deliberately mean to. For example, you're logged in as
"Sam" and the Shubox uploader for your `avatar` shuttles all images up to
`/users/avatars/sam.jpg`. Similarly, if you have a resource/record that needs a
single photo associated with it, like
`/dealership/:dealership_id/cars/:id/photo.jpg`.

If you are looking to customize _part_ of the s3Key, but want to use some values
that are determined at the time a file is uploaded -- like the filename -- then
you can interpolate some values with representations in the string like:

- `{{domainSlug}}` - the domain slug
- `{{uuid}}` - uuid (the random generated string)
- `{{filename}}` - file name (duh)
- `{{fileExtension}}` - file extension (the "jpg" part of "hello.jpg")
- `{{baseFilename}}` - base filename (the "hello" part of "hello.jpg")

```javascript
s3Key: '/users/avatars/sam.jpg';
s3Key: '/client-name/project-name/{{filename}}';
```

### `extraParams`

Shubox provides a mechanism with which to post custom data via a webhook
to an address of your choosing whenever files are uploaded. This will
allow you to share any information available during your users' session.

```javascript
extraParams: {
  userID: 123,
  userEmail: 'team@shubox.io',
  reecesPiecesOrPBCups: 'cups, obviously'
}
```

## Events

Events are how you hear from Shubox. Each uploader dispatches them on its own
element, and they bubble, so you can listen on one element, or once on
`document` and look at `event.target`.

```javascript
document.addEventListener('shubox:success', (event) => {
  console.log(event.target.id, event.detail.file.s3url);
});
```

Every event except `shubox:queuecomplete` has `detail.file` and
`detail.cancel()`. `cancel()` stops that file; it does nothing once the file has
reached S3.

| Event                  | When                                                                                              | Also in `detail`                          |
| ---------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `shubox:added`         | A file passed the checks and is queued.                                                           |                                           |
| `shubox:sending`       | Just before each attempt to send to S3. Append to `formData` here; the file is appended after.    | `formData`, `xhr`                         |
| `shubox:progress`      | More of the file has been sent.                                                                   |                                           |
| `shubox:success`       | The file is uploaded.                                                                             |                                           |
| `shubox:error`         | A file was rejected or failed. Rejected files have not been `added`.                              | `error`                                   |
| `shubox:canceled`      | `cancel()` was called.                                                                            |                                           |
| `shubox:timeout`       | Signing or sending a file timed out. It may still be retried.                                     | `timeout`                                 |
| `shubox:retry:start`   | The first retry for a file.                                                                       | `error`, `maxRetries`                     |
| `shubox:retry:attempt` | Each retry.                                                                                       | `error`, `attempt`, `delay`, `maxRetries` |
| `shubox:recovered`     | The upload succeeded after retrying, and the completion call got through. Fires before `success`. | `attemptCount`                            |
| `shubox:queuecomplete` | Every file in the batch has ended. No file.                                                       |                                           |

Shubox does not wait for listeners, and one that throws does not stop an upload.

## The File Object

`detail.file` is the `File` itself, with these added:

| Property          |                                                                                                                 |
| ----------------- | --------------------------------------------------------------------------------------------------------------- |
| `s3`              | Its key in the bucket.                                                                                          |
| `s3url`           | Its URL, on your `cdn` if you set one.                                                                          |
| `width`, `height` | In pixels, for images the browser can decode. Set by the time `shubox:sending` fires, and sent to your webhook. |
| `status`          | `'queued'`, `'uploading'`, `'success'`, `'error'` or `'canceled'`.                                              |
| `progress`        | 0 to 1.                                                                                                         |

In TypeScript this is `UploadFile`.

## States and Styling

Shubox ships no CSS. It describes what each element is doing:

| On the element         |                                                                        |
| ---------------------- | ---------------------------------------------------------------------- |
| `data-shubox-state`    | `idle`, `dragover`, `uploading`, `success`, `error` or `offline`       |
| `--shubox-progress`    | CSS variable, 0 to 1, weighted by file size                            |
| `data-shubox-progress` | Whole number, 0 to 100; absent when idle                               |
| `data-shubox-offline`  | `"true"` while offline                                                 |
| classes                | `shubox-uploading`, `shubox-success`, `shubox-error`, `shubox-offline` |

A _batch_ starts when a file is added while nothing is queued or uploading.
With several files the state is the first that applies of: offline, dragover,
uploading, error (any file in the batch failed), success, idle. `success` and
`error` stay until the next batch.

```css
.upload {
  cursor: pointer;
  border: 2px dashed silver;
  background: linear-gradient(
    to right,
    #bce29e calc(var(--shubox-progress, 0) * 100%),
    transparent 0
  );
}

.upload[data-shubox-state='dragover'] {
  border-color: #7c5cd1;
}
.upload[data-shubox-state='error'] {
  border-color: crimson;
}
.upload[data-shubox-state='offline'] {
  opacity: 0.5;
  cursor: not-allowed;
}
```

## Errors, Retries and Offline

`detail.error` on `shubox:error` is always one of these classes, each of which
extends `ShuboxError`:

| Class             |                                                                         |
| ----------------- | ----------------------------------------------------------------------- |
| `ValidationError` | The file was rejected: its type, size, or the `maxFiles` limit.         |
| `SignatureError`  | Shubox would not sign the upload.                                       |
| `UploadError`     | S3 refused the file (`statusCode`), or the completion call was refused. |
| `NetworkError`    | A request could not get through, or got 429 or a 5xx.                   |
| `TimeoutError`    | A request took too long.                                                |
| `OfflineError`    | The browser is offline.                                                 |

They are named exports; with a `<script>` tag they are properties of `Shubox`,
such as `Shubox.OfflineError`. Each has `code`, `message`, `recoverable` and
sometimes `originalError`.

```javascript
import Shubox, { OfflineError, ValidationError } from 'shubox';

document.addEventListener('shubox:error', ({ detail: { error, file } }) => {
  if (error instanceof ValidationError) {
    notify(`${file.name}: ${error.message}`);
  } else if (error instanceof OfflineError) {
    notify('You appear to be offline.');
  } else {
    notify(`Upload of ${file.name} failed: ${error.message}`);
  }
});
```

**Retries.** Network failures, timeouts, 429 and 5xx responses are retried with
exponential backoff (1s, 2s, 4s…), `retryAttempts` times after the first try.
Other 4xx responses are not retried. The retry and timeout events cover signing
and sending a file; retries of the completion call are silent.

**Success.** A file that reached S3 has succeeded. Shubox then tells its server,
which calls your webhook. If that call still fails after its retries,
`shubox:success` fires and the form field is filled as usual, followed by a
`shubox:error` for the same file. Its `status` stays `'success'`.

**Offline.** While the browser is offline the element shows the `offline` state
and the file dialog does not open. Uploads that had not reached S3 fail with
`OfflineError`, as do files dropped, pasted or passed to `upload()`. Nothing is
queued for later, so add files again once back online. `offlineCheck: false`
turns all of this off.

## Form Elements

When the element is an `<input>` or `<textarea>`, Shubox writes into its value.

`successTemplate` is written when an upload succeeds, and `uploadingTemplate`,
if set, while it is in progress; the success text then replaces it. If the user
deletes the placeholder meanwhile, nothing is written.

With `uploadingTemplate`, `'append'` and `'insertAtCursor'` keep several files in
the order they were picked. The placeholder stays if an upload fails or is
canceled; change it from a `shubox:error` or `shubox:canceled` listener if you
don't want that.

Placeholders:

- `{{height}}`, `{{width}}` - image size, empty if unknown
- `{{name}}` - filename
- `{{s3}}` - path of s3 object
- `{{s3url}}` - url to file, empty until the upload succeeds
- `{{size}}` - file size in bytes
- `{{type}}` - file type

`textBehavior` says where the text goes: `'replace'` the whole value (the
default), `'append'` to it, or `'insertAtCursor'` (textareas only).

# Migrating from 2.x

3.0 replaces [Dropzone](https://www.dropzone.dev) with the browser's own APIs.

## Callbacks are now events

```javascript
// 2.x
new Shubox('#upload', { key, success: (file) => save(file.s3url) });

// 3.0
new Shubox('#upload', { key });
document
  .getElementById('upload')
  .addEventListener('shubox:success', (e) => save(e.detail.file.s3url));
```

| 2.x option                     | 3.0                                                                      |
| ------------------------------ | ------------------------------------------------------------------------ |
| `addedfile`                    | `shubox:added`                                                           |
| `sending(file, xhr, formData)` | `shubox:sending` (`detail.file`, `detail.xhr`, `detail.formData`)        |
| `success`                      | `shubox:success`                                                         |
| `error(file, message)`         | `shubox:error`; `detail.error` is always a `ShuboxError`, never a string |
| `canceled`, `removedfile`      | `shubox:canceled`                                                        |
| `queuecomplete`                | `shubox:queuecomplete`                                                   |
| `onRetry`                      | `shubox:retry:attempt`                                                   |

## Removed

- **Transforms.** `transforms`, `transformCallbacks`, `transformName`,
  `file.transform(s)` and `TransformError`. Shubox no longer transforms files.
- **Previews and thumbnails**, including `previewsContainer`.
- **Other Dropzone options.** Only those in the [options table](#options) do
  anything. `.dz-*` classes and `element.dropzone` are gone.
- **`s3urlTemplate`.** Use `successTemplate`.
- **`Shubox.instances`, `shubox.element`, `shubox.callbacks`, `shubox.options`,
  `shubox.selector` and `shubox.init()`.**
- **Dropped folders.** Drop files.

## Changed

- `file.status` is `'queued'`, `'uploading'`, `'success'`, `'error'` or
  `'canceled'`; `file.progress` is 0 to 1. `file.upload`, `file.accepted` and
  `file.postData` are gone.
- `success` fires after the completion call. If that call fails, you get
  `success` and then `error` (2.x gave neither).
- `maxFiles` limits one batch, not every file over the element's life.
- Every request is retried `retryAttempts` times after the first try. 2.x did not
  retry most failures of the S3 upload, and made 3 tries in total for the others.
- Going offline fails unfinished uploads with `OfflineError`; 2.x canceled them.
- `data-shubox-progress` is now a whole number. CSS such as
  `[data-shubox-progress^='1.']` no longer matches; use `--shubox-progress`.
- Events are no longer cancelable. Use `detail.cancel()` to stop a file.
- In templates every occurrence of a placeholder is filled (2.x filled the
  first), and unknown values are empty rather than `undefined`.
- `textBehavior: 'insertAtCursor'` now inserts at the cursor without an
  `uploadingTemplate` (2.x inserted at the start).
- Image `width` and `height` are read for images of any size, and are set before
  the upload starts.
- `upload()` throws if no element matched.
- `shubox:error` has `detail.error` and `detail.file`. Read `detail.error.message`
  and `detail.error.code` in place of `detail.message` and `detail.code`.
- A click anywhere in the element opens the file dialog, except on links, buttons
  and form controls inside it. 2.x opened only on a click on the element itself.
- The upload timeout is time with nothing sent, not a limit on the whole upload,
  so a large file on a slow connection can finish.
- Image sizes are read through a `blob:` URL. Under a strict
  Content-Security-Policy, allow `img-src blob:`.
- `AbortSignal.any` is required, in your test environment too.
- Passing a removed option logs a warning.
- The S3 request no longer sends Dropzone's `Accept`, `Cache-Control` and
  `X-Requested-With` headers.

# Development Notes

## Architecture

- `src/shubox/core/` - `Shubox` (the public class, one `Uploader` per element),
  `Uploader` (queue, state, events), options and types
- `src/shubox/input/` - drop, file dialog and paste
- `src/shubox/files/` - file checks and image size
- `src/shubox/api/` - signature and completion calls, the S3 request, retries
- `src/shubox/dom/` - element state and form field writing
- `src/shubox/errors/` - error classes

## Development Setup

_Clone this repo:_

```sh
git clone https://github.com/shuboxio/shubox.js.git shubox.js
cd ./shubox.js
```

_Set everything up_

```sh
./bin/setup
```

This will install dependencies, build the demo html files, and copy local
demo config files.

_Grab your "Sandbox" key from the [Shubox dashboard](https://dashboard.shubox.io/v2/sandbox)._

```sh
open http://dashboard.shubox.io/v2/sandbox.txt
```

_Place your key into shubox_config.js as a global variable_. This will allow
your local dev/example server to use your sandbox key. This is done within
`./bin/setup` but, just in case:

```sh
cp demo/javascript/shubox_config_sample.js \
   demo/javascript/shubox_config.js

echo "var shuboxSandboxKey = '[SANDBOX KEY GOES HERE]';" > \
   demo/javascript/shubox_config.js
```

_Run local example server_

```sh
npm run dev
# ... then open up http://localhost:8888/demo/
```

`npm run dev` first builds `dist/shubox.umd.js`, which the Standalone Script
demo loads. Restart it to rebuild that file; the other demos use the source and
update as you edit.

## Tests and Builds

```sh
npm test               # unit and behaviour tests
npm run test:package   # builds, then imports and type-checks the package as an app would
npm run build
```

The build produces:

- ES module: `dist/shubox.es.js` (21 kB, 7 kB gzipped)
- UMD module: `dist/shubox.umd.js` (16 kB, 6 kB gzipped)
- Type declarations in `dist/src/`

# Code of Conduct

We believe in safe, open, and inclusive environments to collaborate in. As such
this project adheres to the Contributor Covenant code of conduct. By
participating, you are expected to uphold this code. Please report unacceptable
behavior to [team@shubox.io](mailto://team@shubox.io).
