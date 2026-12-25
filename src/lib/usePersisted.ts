import { useState } from 'react';

/** A display preference kept on this device. */
export function usePersisted<T>(name: string, fallback: T): [T, (value: T) => void] {
  const key = `lifeos:${name}`;
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = localStorage.getItem(key);
      return stored === null ? fallback : (JSON.parse(stored) as T);
    } catch {
      return fallback;
    }
  });
  const save = (next: T): void => {
    setValue(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Private browsing: the preference lasts until the page is closed.
    }
  };
  return [value, save];
}
