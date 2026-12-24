// Replaces the current selection with `text`. The caller places the cursor afterwards.
export function insertAtCursor(el: HTMLInputElement | HTMLTextAreaElement, text: string): void {
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? start;

  el.value = el.value.slice(0, start) + text + el.value.slice(end);
}
