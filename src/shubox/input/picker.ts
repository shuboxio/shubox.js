export interface PickerOptions {
  onFiles: (files: File[]) => void;
  signal: AbortSignal;
  accept: string;
  multiple: boolean;
  capture?: string;
  /** `true` for the element itself, or a selector or element to click instead. */
  clickable: boolean | string | HTMLElement | null;
  /** While this returns true, clicks do not open the picker. */
  disabled?: () => boolean;
}

const CONTROLS = 'a, button, input, label, select, textarea';

/** Opens the system file picker when the element (or `clickable`) is clicked. */
export function attachPicker(el: HTMLElement, options: PickerOptions): void {
  const { onFiles, signal, accept, multiple, capture, clickable, disabled } = options;
  if (!clickable || signal.aborted) return;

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

  const targets =
    clickable === true
      ? [el]
      : typeof clickable === 'string'
        ? Array.from(document.querySelectorAll<HTMLElement>(clickable))
        : [clickable];

  for (const target of targets) {
    target.addEventListener(
      'click',
      (event) => {
        if (disabled?.()) return;

        const control = (event.target as Element).closest(CONTROLS);
        if (control && control !== target && target.contains(control)) return;

        // A link or button used to open the picker should not navigate or submit.
        if (target.matches('a, button')) event.preventDefault();
        input.click();
      },
      { signal },
    );
  }
}
