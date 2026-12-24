// @vitest-environment jsdom
//
// What Shubox sends over the network and writes into the page, through its
// public surface only. Written against 2.1.0 and kept through the 3.0 rewrite.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import Shubox from '../../src/shubox';
import { fakeNetwork, S3_URL, SIGNATURE } from '../support/network';

const textFile = () => new File(['hi'], 'a b.txt', { type: 'text/plain' });

let network: ReturnType<typeof fakeNetwork>;

const setup = (markup: string, options: Record<string, unknown> = {}) => {
  document.body.innerHTML = markup;
  return new Shubox('#u', { key: 'k', acceptedFiles: 'text/plain', ...options } as any);
};

const upload = async (shubox: Shubox) => {
  shubox.upload(textFile() as any);
  await network.settle();
};

const element = () => document.getElementById('u') as HTMLElement;
const textarea = () => document.getElementById('u') as HTMLTextAreaElement;

beforeEach(() => {
  network = fakeNetwork();
});

afterEach(() => network.restore());

describe('requests', () => {
  it('asks for a signature with the file name, size, type and key', async () => {
    await upload(setup('<div id="u"></div>'));

    const [signature] = network.of('signature');
    expect(signature.url).toBe('https://api.shubox.io/signatures');
    expect(signature.headers['X-Shubox-Client']).toBeTruthy();
    expect(signature.fields).toEqual([
      ['file[name]', 'a_b.txt'],
      ['file[size]', '2'],
      ['file[type]', 'text/plain'],
      ['key', 'k'],
      ['s3Key', 'undefined'],
    ]);
  });

  it('posts the signature fields to S3, with the file last', async () => {
    await upload(setup('<div id="u"></div>'));

    const [s3] = network.of('s3');
    expect(s3.url).toBe('https://s3.test/bucket');
    expect(s3.fields).toEqual([
      ['aws_endpoint', 'https://s3.test/bucket'],
      ['key', 'abc/a.txt'],
      ['policy', 'p'],
      ['file', 'file:a b.txt'],
    ]);
  });

  it('tells the API the upload finished', async () => {
    await upload(setup('<div id="u"></div>', { extraParams: { userId: 7 } }));

    const [complete] = network.of('complete');
    expect(complete.url).toBe('https://api.shubox.io/uploads');
    expect(complete.headers['X-Shubox-Client']).toBeTruthy();

    const fields = Object.fromEntries(complete.fields);
    expect(fields).toMatchObject({
      'extraParams[userId]': '7',
      'file[name]': 'a_b.txt',
      'file[s3Path]': 'abc/a.txt',
      'file[s3Url]': S3_URL,
      'file[size]': '2',
      'file[type]': 'text/plain',
      key: 'k',
    });
    expect(fields['file[lastModified]']).toMatch(/^\d+$/);
    // The API takes the bucket from the key.
    expect(fields).not.toHaveProperty('bucket');
  });
});

describe('the page', () => {
  it('marks the element as successful', async () => {
    await upload(setup('<div id="u"></div>'));

    expect(element().classList.contains('shubox-success')).toBe(true);
    expect(element().classList.contains('shubox-uploading')).toBe(false);
  });

  it('replaces the textarea value with the URL', async () => {
    const shubox = setup('<textarea id="u">old</textarea>');
    await upload(shubox);

    expect(textarea().value).toBe(S3_URL);
  });

  it('appends the URL to the textarea value', async () => {
    const shubox = setup('<textarea id="u">old </textarea>', { textBehavior: 'append' });
    await upload(shubox);

    expect(textarea().value).toBe(`old ${S3_URL}`);
  });

  it('inserts the URL at the cursor', async () => {
    const shubox = setup('<textarea id="u">abcd</textarea>', { textBehavior: 'insertAtCursor' });
    textarea().setSelectionRange(2, 2);
    await upload(shubox);

    expect(textarea().value).toBe(`ab${S3_URL}cd`);
  });

  it('inserts at the cursor when there is an uploading template', async () => {
    const shubox = setup('<textarea id="u">abcd</textarea>', {
      textBehavior: 'insertAtCursor',
      uploadingTemplate: '[uploading]',
    });
    textarea().setSelectionRange(2, 2);
    await upload(shubox);

    expect(textarea().value).toBe(`ab${S3_URL}cd`);
  });

  it('shows the uploading template, then replaces it with the success template', async () => {
    network.restore();
    network = fakeNetwork({ holdS3: true });

    await upload(
      setup('<textarea id="u"></textarea>', {
        uploadingTemplate: '[uploading {{name}}]',
        successTemplate: '[{{name}}]({{s3url}})',
      }),
    );
    expect(textarea().value).toBe('[uploading a b.txt]');

    network.xhrs[0].respond(201);
    await network.settle();
    expect(textarea().value).toBe(`[a b.txt](${S3_URL})`);
  });

  it('serves the URL from the CDN when one is given', async () => {
    await upload(setup('<textarea id="u"></textarea>', { cdn: 'https://cdn.test' }));

    expect(textarea().value).toBe('https://cdn.test/abc/a.txt');
  });

  // The API signs a path-style endpoint, but S3 may answer in either style.
  it.each([
    [
      'a virtual-hosted URL',
      'sandbox',
      'https://sandbox.s3.amazonaws.com/uuid%2Frandom%2Flogo.png',
      'uuid/random/logo.png',
    ],
    [
      'a path-style URL',
      'sandbox',
      'https://s3.amazonaws.com/sandbox/uuid%2Frandom%2Flogo.png',
      'uuid/random/logo.png',
    ],
    [
      // A path-style URL can name the region differently from the endpoint.
      'a regional path-style URL',
      'sandbox',
      'https://s3.us-west-2.amazonaws.com/sandbox/uuid%2Frandom%2Flogo.png',
      'uuid/random/logo.png',
    ],
    // A hosted bucket's keys start with the bucket's own name.
    [
      'a virtual-hosted URL whose key starts with the bucket name',
      'photos',
      'https://photos.s3.amazonaws.com/photos%2Frandom%2Flogo.png',
      'photos/random/logo.png',
    ],
    [
      'a path-style URL whose key starts with the bucket name',
      'photos',
      'https://s3.amazonaws.com/photos/photos%2Frandom%2Flogo.png',
      'photos/random/logo.png',
    ],
    [
      'a virtual-hosted URL for a bucket with dots in its name',
      'img.example.com',
      'https://img.example.com.s3.amazonaws.com/random%2Flogo.png',
      'random/logo.png',
    ],
  ])('keeps the whole object path on the CDN, given %s', async (_, bucket, location, path) => {
    network.restore();
    network = fakeNetwork({
      holdS3: true,
      signature: { ...SIGNATURE, aws_endpoint: `https://s3.amazonaws.com/${bucket}/` },
    });

    await upload(setup('<textarea id="u"></textarea>', { cdn: 'https://cdn.test' }));
    network.xhrs[0].respond(201, `<PostResponse><Location>${location}</Location></PostResponse>`);
    await network.settle();

    expect(textarea().value).toBe(`https://cdn.test/${path}`);
  });
});
