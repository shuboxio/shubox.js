export interface PasteOptions {
  onFiles: (files: File[]) => void;
  signal: AbortSignal;
}

/** Accepts files pasted into the element. Pasted text is left alone. */
export function attachPaste(el: HTMLElement, options: PasteOptions): void {
  const { onFiles, signal } = options;

  el.addEventListener(
    'paste',
    (event) => {
      const items = Array.from((event as ClipboardEvent).clipboardData?.items ?? []);
      const files = items
        .filter((item) => item.kind === 'file')
        .map((item) => item.getAsFile())
        .filter((file): file is File => file !== null);

      if (files.length) onFiles(files);
    },
    { signal },
  );
}
