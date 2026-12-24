// A fake network: `fetch` for the Shubox API and `XMLHttpRequest` for S3.
import { vi } from 'vitest';

export interface Call {
  kind: 'signature' | 's3' | 'complete';
  url: string;
  headers: Record<string, string>;
  fields: [string, string][];
}

export interface FakeNetworkOptions {
  /** Statuses for successive requests of each kind. When a list runs out, requests succeed. */
  signatureStatus?: number[];
  s3Status?: number[];
  completeStatus?: number[];
  /** Replaces the signature reply body. */
  signature?: Record<string, string>;
  /** Leave S3 requests open until the test answers them through `xhrs`. */
  holdS3?: boolean;
}

export const SIGNATURE = {
  aws_endpoint: 'https://s3.test/bucket',
  key: 'abc/a.txt',
  policy: 'p',
};

export const S3_URL = 'https://s3.test/bucket/abc/a.txt';

const S3_BODY =
  '<PostResponse><Location>https://s3.test/bucket/abc%2Fa.txt</Location></PostResponse>';

function entries(body: unknown): [string, string][] {
  if (!(body instanceof FormData)) return [];

  return [...body.entries()].map(([name, value]) => [
    name,
    typeof value === 'string' ? value : `file:${value.name}`,
  ]);
}

export interface FakeXhr {
  aborted: boolean;
  timeout: number;
  headers: Record<string, string>;
  progress(loaded: number, total: number): void;
  respond(status: number, body?: string): void;
  fail(): void;
  expire(): void;
}

export function fakeNetwork(options: FakeNetworkOptions = {}) {
  const calls: Call[] = [];
  const xhrs: FakeXhr[] = [];
  const signatureStatus = [...(options.signatureStatus ?? [])];
  const s3Status = [...(options.s3Status ?? [])];
  const completeStatus = [...(options.completeStatus ?? [])];

  class Xhr implements FakeXhr {
    readyState = 0;
    status = 0;
    statusText = '';
    responseText = '';
    response = '';
    responseType = '';
    timeout = 0;
    withCredentials = false;
    aborted = false;
    headers: Record<string, string> = {};
    url = '';
    upload: { onprogress: ((event: unknown) => void) | null } = { onprogress: null };
    onload: ((event: unknown) => void) | null = null;
    onerror: ((event: unknown) => void) | null = null;
    ontimeout: ((event: unknown) => void) | null = null;
    onabort: ((event: unknown) => void) | null = null;
    onprogress: ((event: unknown) => void) | null = null;

    open(_method: string, url: string) {
      this.url = url;
      this.readyState = 1;
    }

    setRequestHeader(name: string, value: string) {
      this.headers[name] = value;
    }

    getResponseHeader(name: string) {
      return name.toLowerCase() === 'content-type' ? 'application/xml' : null;
    }

    send(body: unknown) {
      calls.push({ kind: 's3', url: this.url, headers: this.headers, fields: entries(body) });
      xhrs.push(this);

      if (options.holdS3) return;

      setTimeout(() => {
        if (this.aborted) return;
        this.progress(1, 2);
        this.respond(s3Status.shift() ?? 201);
      }, 0);
    }

    abort() {
      this.aborted = true;
      this.readyState = 4;
      this.onabort?.({});
    }

    progress(loaded: number, total: number) {
      this.upload.onprogress?.({ lengthComputable: true, loaded, total, target: this });
    }

    respond(status: number, body: string = status < 300 ? S3_BODY : '<Error></Error>') {
      this.status = status;
      this.readyState = 4;
      this.responseText = body;
      this.response = body;
      this.onload?.({ target: this });
    }

    fail() {
      this.readyState = 4;
      this.onerror?.({ target: this });
    }

    expire() {
      this.readyState = 4;
      this.ontimeout?.({ target: this });
    }
  }

  const fakeFetch = async (input: unknown, init: RequestInit = {}) => {
    if (init.signal?.aborted) throw new DOMException('Aborted', 'AbortError');

    const url = String(input);
    const kind = url.endsWith('/signatures') ? 'signature' : 'complete';
    calls.push({
      kind,
      url,
      headers: { ...(init.headers as Record<string, string>) },
      fields: entries(init.body),
    });

    const status = (kind === 'signature' ? signatureStatus : completeStatus).shift() ?? 200;
    const body = kind === 'signature' ? (options.signature ?? SIGNATURE) : {};

    return new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  };

  vi.stubGlobal('fetch', fakeFetch);
  vi.stubGlobal('XMLHttpRequest', Xhr);

  return {
    calls,
    xhrs,
    of(kind: Call['kind']) {
      return calls.filter((call) => call.kind === kind);
    },
    /** Let pending requests and their follow-ups run. Needs real timers. */
    async settle() {
      for (let i = 0; i < 25; i++) {
        await new Promise((resolve) => setTimeout(resolve, 1));
      }
    },
    restore() {
      vi.unstubAllGlobals();
    },
  };
}
