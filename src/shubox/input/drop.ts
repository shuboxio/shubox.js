export interface DropOptions {
  onFiles: (files: File[]) => void;
  /** Files are being dragged over the element, or have left it. */
  onHover: (over: boolean) => void;
  signal: AbortSignal;
}

/** Accepts files dropped on the element. Other drags, such as text, are left to the browser. */
export function attachDrop(el: HTMLElement, options: DropOptions): void {
  const { onFiles, onHover, signal } = options;

  const listen = (type: string, handle: (event: DragEvent) => void) => {
    el.addEventListener(
      type,
      (event) => {
        const drag = event as DragEvent;
        if (Array.from(drag.dataTransfer?.types ?? []).includes('Files')) handle(drag);
      },
      { signal },
    );
  };

  listen('dragenter', (event) => {
    event.preventDefault();
    onHover(true);
  });

  listen('dragover', (event) => {
    event.preventDefault();
    // A drag that only allows a move, such as from Chrome's downloads, is
    // refused if answered with 'copy'.
    const allowed = event.dataTransfer!.effectAllowed;
    event.dataTransfer!.dropEffect = allowed === 'move' || allowed === 'linkMove' ? 'move' : 'copy';
    onHover(true);
  });

  listen('dragleave', (event) => {
    // Moving between the element's own children also fires dragleave.
    const to = event.relatedTarget as Node | null;
    if (!to || !el.contains(to)) onHover(false);
  });

  listen('drop', (event) => {
    event.preventDefault();
    onHover(false);

    const files = Array.from(event.dataTransfer!.files);
    if (files.length) onFiles(files);
  });
}
