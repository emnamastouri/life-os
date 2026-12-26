import { useEffect, useSyncExternalStore } from 'react';

/** 'auto' after a while without any gesture, 'manual' when the person asked for it. */
export type ScreensaverState = 'auto' | 'manual' | null;

let state: ScreensaverState = null;
const listeners = new Set<() => void>();

function set(next: ScreensaverState): void {
  state = next;
  for (const listener of listeners) listener();
}

export async function startScreensaver(how: 'auto' | 'manual'): Promise<void> {
  if (state) return;
  // A browser only allows the whole screen after a click. It comes first: what opens later is drawn above.
  if (how === 'manual') {
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      // Not available on an iPhone, for example: the window is enough.
    }
  }
  set(how);
}

export function stopScreensaver(): void {
  set(null);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
}

export const useScreensaver = (): ScreensaverState =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );

const GESTURES = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;

/** Calls `onIdle` once, after this many minutes without any gesture while the page is in sight. Null for never. */
export function useIdle(minutes: number | null, onIdle: () => void): void {
  useEffect(() => {
    if (!minutes) return;
    const limit = minutes * 60_000;
    let last = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = (): void => {
      const left = last + limit - Date.now();
      if (left <= 0) onIdle();
      else timer = setTimeout(check, left);
    };
    const onGesture = (): void => {
      last = Date.now();
    };
    // Coming back to the page counts as a gesture.
    const onSight = (): void => {
      clearTimeout(timer);
      onGesture();
      if (!document.hidden) timer = setTimeout(check, limit);
    };
    onSight();
    document.addEventListener('visibilitychange', onSight);
    for (const name of GESTURES) window.addEventListener(name, onGesture, { capture: true, passive: true });
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onSight);
      for (const name of GESTURES) window.removeEventListener(name, onGesture, { capture: true });
    };
  }, [minutes, onIdle]);
}
