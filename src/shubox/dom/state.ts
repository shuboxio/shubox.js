export type ElementState = 'idle' | 'dragover' | 'uploading' | 'success' | 'error' | 'offline';

const CLASSES: Partial<Record<ElementState, string>> = {
  uploading: 'shubox-uploading',
  success: 'shubox-success',
  error: 'shubox-error',
  offline: 'shubox-offline',
};

/** Writes the state onto the element for CSS and scripts to read. */
export function renderState(el: HTMLElement, state: ElementState, progress: number): void {
  el.dataset.shuboxState = state;
  el.style.setProperty('--shubox-progress', String(progress));

  if (state === 'idle') delete el.dataset.shuboxProgress;
  else el.dataset.shuboxProgress = String(Math.round(progress * 100));

  if (state === 'offline') el.dataset.shuboxOffline = 'true';
  else delete el.dataset.shuboxOffline;

  for (const [name, className] of Object.entries(CLASSES)) {
    el.classList.toggle(className, name === state);
  }
}

export function clearState(el: HTMLElement): void {
  delete el.dataset.shuboxState;
  delete el.dataset.shuboxProgress;
  delete el.dataset.shuboxOffline;
  el.style.removeProperty('--shubox-progress');
  el.classList.remove(...Object.values(CLASSES));
}
