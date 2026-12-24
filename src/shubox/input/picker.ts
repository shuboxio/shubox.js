/** `true` for the element itself, or a selector or element to click instead. */
export type Clickable = boolean | string | HTMLElement | null;

export interface PickerOptions {
  onFiles: (files: File[]) => void;
  signal: AbortSignal;
  accept: string;
  multiple: boolean;
  capture?: string;
  /** An array is what `shareOut` gave this element. */
  clickable: Clickable | HTMLElement[];
  /** While this returns true, clicks do not open the picker. */
  disabled?: () => boolean;
}

const CONTROLS = 'a, button, input, label, select, textarea';
const ACTS_ON_CLICK = 'a, button, input[type=submit], input[type=image]';

const find = (clickable: string | HTMLElement | HTMLElement[]) =>
  typeof clickable === 'string'
    ? Array.from(document.querySelectorAll<HTMLElement>(clickable))
    : clickable;

/**
 * Divides what `clickable` names between `elements`, so that each thing clicked
 * opens one dialog: that of the element nearest to it in the page.
 */
export function shareOut(clickable: string | HTMLElement, elements: HTMLElement[]) {
  const targets = [find(clickable)].flat();
  const shares = new Map(elements.map((element) => [element, [] as HTMLElement[]]));
  for (const target of targets) shares.get(nearest(target, elements))?.push(target);

  return { found: targets.length > 0, shares };
}

/**
 * The closest container of `target` that holds any of `elements` decides. Of
 * those it holds, the one just before `target` wins, or else the first.
 */
function nearest(target: HTMLElement, elements: HTMLElement[]): HTMLElement {
  for (let node: Node | null = target; node; node = node.parentNode) {
    if (elements.includes(node as HTMLElement)) return node as HTMLElement;

    const held = elements.filter((element) => node!.contains(element));
    if (held.length === 0) continue;

    const before = held.filter(
      (element) => element.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING,
    );

    return before[before.length - 1] ?? held[0];
  }

  return elements[0];
}

/** Opens the system file picker when the element (or `clickable`) is clicked. */
export function attachPicker(el: HTMLElement, options: PickerOptions): void {
  const { onFiles, signal, accept, multiple, capture, clickable, disabled } = options;
  if (!clickable || signal.aborted) return;

  const targets = clickable === true ? [el] : [find(clickable)].flat();
  if (targets.length === 0) return;

  const input = document.createElement('input');
  input.type = 'file';
  input.hidden = true;
  input.accept = accept;
  input.multiple = multiple;
  if (capture) input.setAttribute('capture', capture);

  input.addEventListener(
    'change',
    () => {
      const files = Array.from(input.files ?? []);
      // Without this, picking the same file again fires no change event.
      input.value = '';
      if (files.length) onFiles(files);
    },
    { signal },
  );
  // Opening the picker is not a click on the page.
  input.addEventListener('click', (event) => event.stopPropagation(), { signal });

  document.body.appendChild(input);
  signal.addEventListener('abort', () => input.remove(), { once: true });

  for (const target of targets) {
    target.addEventListener(
      'click',
      (event) => {
        const control = (event.target as Element).closest(CONTROLS);
        if (control && control !== target && target.contains(control)) return;

        // A link or button used to open the picker should not navigate or submit,
        // whether or not the picker may open just now.
        if (target.matches(ACTS_ON_CLICK)) event.preventDefault();
        if (!disabled?.()) input.click();
      },
      { signal },
    );
  }
}
