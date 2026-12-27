import { mendArabic } from './arabic';

/** The window whose text should be read again. */
let doubtful: Element | null = null;
const listeners = new Set<() => void>();

export const subscribePaste = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const isDoubtful = (sheet: Element | null): boolean => sheet !== null && sheet === doubtful;

/** Repair Arabic pasted from a PDF, in every field. Any other text goes in exactly as it was copied. */
export function watchPaste(warn: () => void): () => void {
  const onPaste = (event: ClipboardEvent): void => {
    const field = event.target;
    if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) || field.readOnly) return;
    const copied = (event.clipboardData?.getData('text/plain') ?? '').replace(/\r\n?/g, '\n');
    const { text, isShuffled } = mendArabic(copied);
    if (isShuffled) {
      doubtful = field.closest('dialog');
      if (!doubtful) warn();
      for (const listener of listeners) listener();
      // The remark takes some room: keep the field in sight.
      requestAnimationFrame(() => field.scrollIntoView({ block: 'nearest' }));
    }
    if (text === copied) return;
    // Typed by the browser rather than set from here: Ctrl+Z keeps working, and the form hears about it.
    const line = field instanceof HTMLInputElement ? text.replace(/\s*\n\s*/g, ' ') : text;
    if (document.execCommand('insertText', false, line)) event.preventDefault();
  };
  document.addEventListener('paste', onPaste);
  return () => document.removeEventListener('paste', onPaste);
}
