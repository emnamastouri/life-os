import { useSyncExternalStore } from 'react';
import { isCalm } from './motion';

/** The theme belongs to the device, not to the account: a dark phone can live with a light laptop. */
export type Theme = 'system' | 'light' | 'dark';

const KEY = 'lifeos:theme';
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();

function read(): Theme {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    return 'system';
  }
}

let theme = read();

function apply(): void {
  const dark = theme === 'dark' || (theme === 'system' && systemDark.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#150a10' : '#fcf7f7');
}

apply();
systemDark.addEventListener('change', apply);

export function setTheme(value: Theme): void {
  theme = value;
  try {
    if (value === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, value);
  } catch {
    // Not saved in private browsing; the theme still changes for this visit.
  }
  // Where the browser can do it, one theme melts into the other.
  if (document.startViewTransition && !isCalm()) document.startViewTransition(apply);
  else apply();
  for (const listener of listeners) listener();
}

export const useTheme = (): Theme =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => theme,
  );
