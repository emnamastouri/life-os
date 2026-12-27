import { mendArabic } from './arabic';

/**
 * Read what the phone sent when opening the app: the "Share" menu (?share_title=...) or the "Capture" shortcut.
 * The address is cleaned at once, so that a reload does not open the window again.
 */
export function takeSharedText(): string | null {
  const url = new URL(window.location.href);
  const parts = ['share_title', 'share_text', 'share_url'].map((name) => url.searchParams.get(name)?.trim() ?? '');
  const isCapture = url.searchParams.has('capture');
  if (!isCapture && parts.every((part) => !part)) return null;
  for (const name of ['share_title', 'share_text', 'share_url', 'capture']) url.searchParams.delete(name);
  window.history.replaceState(window.history.state, '', url);
  // Many apps repeat the link or the title inside the text.
  const text = parts
    .filter(
      (part, i) => part && !parts.some((other, j) => j !== i && other.includes(part) && (other !== part || j < i)),
    )
    .join(' ');
  return mendArabic(text).text;
}
