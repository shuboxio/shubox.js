import { resolveOptions, type ShuboxUserOptions } from '../../src/shubox/core/options';
import { Uploader } from '../../src/shubox/core/Uploader';

const EVENTS = [
  'added',
  'sending',
  'progress',
  'success',
  'error',
  'canceled',
  'timeout',
  'retry:start',
  'retry:attempt',
  'recovered',
  'queuecomplete',
] as const;

export interface Seen {
  type: string;
  detail: any;
  state: string | undefined;
}

export const file = (name = 'a.txt', contents = 'hi', type = 'text/plain') =>
  new File([contents], name, { type });

/** An uploader on a fresh element, with every event it fires recorded. */
export function mount(options: ShuboxUserOptions = {}, markup = '<div id="u"></div>') {
  document.body.innerHTML = markup;
  const el = document.getElementById('u') as HTMLElement;
  const uploader = new Uploader(
    el,
    resolveOptions({ key: 'k', acceptedFiles: 'text/plain', ...options }),
  );
  const seen: Seen[] = [];

  for (const name of EVENTS) {
    el.addEventListener(`shubox:${name}`, (event) => {
      const { detail } = event as CustomEvent;
      seen.push({ type: name, detail, state: el.dataset.shuboxState });
    });
  }

  return {
    el,
    uploader,
    seen,
    types: () => seen.map((event) => event.type),
    of: (type: (typeof EVENTS)[number]) => seen.filter((event) => event.type === type),
  };
}
