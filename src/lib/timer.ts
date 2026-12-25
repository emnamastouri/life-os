import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ResearchActivity } from '@/data/schema';
import { tr } from './i18n';

/** The Deep Work timer. It survives a reload or a closed tab, because only the start time is stored. */
export interface Timer {
  activity: ResearchActivity;
  note: string;
  /** Planned length in minutes, 0 for an open-ended session. */
  target: number;
  /** Milliseconds counted before the last pause. */
  elapsed: number;
  /** When it was last started, or null while paused. */
  startedAt: number | null;
  notified: boolean;
}

const KEY = 'lifeos:timer';
const listeners = new Set<() => void>();

function read(): Timer | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Timer | null;
    return value && typeof value.elapsed === 'number' ? value : null;
  } catch {
    return null;
  }
}

let current = read();

function save(value: Timer | null): void {
  current = value;
  try {
    if (value) localStorage.setItem(KEY, JSON.stringify(value));
    else localStorage.removeItem(KEY);
  } catch {
    // The timer still works until the tab is closed.
  }
  for (const listener of listeners) listener();
}

window.addEventListener('storage', (event) => {
  if (event.key !== KEY) return;
  current = read();
  for (const listener of listeners) listener();
});

export const elapsedMs = (timer: Timer): number =>
  timer.elapsed + (timer.startedAt === null ? 0 : Math.max(0, Date.now() - timer.startedAt));

export function startTimer(activity: ResearchActivity, target: number, note = ''): void {
  save({ activity, target, note, elapsed: 0, startedAt: Date.now(), notified: false });
  if (target > 0 && 'Notification' in window && Notification.permission === 'default') {
    void Notification.requestPermission();
  }
}

export function pauseTimer(): void {
  if (current?.startedAt) save({ ...current, elapsed: elapsedMs(current), startedAt: null });
}

export function resumeTimer(): void {
  if (current && current.startedAt === null) save({ ...current, startedAt: Date.now() });
}

export const clearTimer = (): void => save(null);
/** Bring back a session that was dropped by mistake. */
export const restoreTimer = (timer: Timer): void => save(timer);

async function notify(timer: Timer): Promise<void> {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const title = tr('Bloc de recherche terminé', 'Research block finished');
  const options = {
    body: tr(
      `${timer.target} minutes de concentration. Pense à enregistrer la session.`,
      `${timer.target} minutes of focus. Remember to save the session.`,
    ),
    icon: 'icon-192.png',
  };
  try {
    // Phones only accept notifications sent through the service worker.
    const worker = await navigator.serviceWorker?.getRegistration();
    if (worker) await worker.showNotification(title, options);
    else new Notification(title, options);
  } catch {
    // The end of the session is also visible in the app.
  }
}

export function useTimer(): { timer: Timer | null; ms: number } {
  const timer = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
  const [, tick] = useState(0);
  useEffect(() => {
    if (!timer?.startedAt) return;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [timer]);
  return { timer, ms: timer ? elapsedMs(timer) : 0 };
}

/** Called every second by the timer bar: tells the person once when the planned time is over. */
export function checkTarget(): void {
  if (!current || current.notified || !current.target) return;
  if (elapsedMs(current) < current.target * 60_000) return;
  void notify(current);
  save({ ...current, notified: true });
}

export function clock(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${h ? `${h}:` : ''}${two(Math.floor((total % 3600) / 60))}:${two(total % 60)}`;
}
