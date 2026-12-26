import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { toDay } from '@/lib/dates';
import { buildPeriods, type Period } from '@/lib/periods';
import { usePersisted } from '@/lib/usePersisted';
import { readSettings } from './defaults';
import type { SettingsData, TableName, Tables } from './schema';
import { getSession, subscribeSession, type Session } from './session';
import { store } from './store';
import { isSignUpOpen } from './supabase';

export function useTable<T extends TableName>(table: T): Tables[T][] {
  return useSyncExternalStore(store.subscribe, () => store.list(table));
}

export function useSettings(): SettingsData {
  const rows = useTable('settings');
  return useMemo(() => readSettings(rows), [rows]);
}

export const useSession = (): Session => useSyncExternalStore(subscribeSession, getSession);

/** Can anyone create an account on this site? Until Supabase answers, show what it said last time. */
export function useSignUpOpen(): boolean {
  const [isOpen, setOpen] = usePersisted<boolean>('signup', true);
  // Once per visit.
  useEffect(() => {
    isSignUpOpen().then(setOpen, () => undefined);
  }, []);
  return isOpen;
}

export const usePendingCount = (): number => useSyncExternalStore(store.subscribe, () => store.dirtyCount());

export const useStorageError = (): string | null => useSyncExternalStore(store.subscribe, () => store.storageError);

function everyMinute(listener: () => void): () => void {
  const id = setInterval(listener, 15_000);
  document.addEventListener('visibilitychange', listener);
  return () => {
    clearInterval(id);
    document.removeEventListener('visibilitychange', listener);
  };
}

/** Today and the current minute, kept up to date while the app stays open. */
export function useNow(): { today: string; minutes: number } {
  const stamp = useSyncExternalStore(everyMinute, () => Math.floor(Date.now() / 60_000));
  return useMemo(() => {
    const date = new Date(stamp * 60_000);
    return { today: toDay(date), minutes: date.getHours() * 60 + date.getMinutes() };
  }, [stamp]);
}

/** Every pay period with its days and its money, the most recent first. */
export function usePeriods(): Period[] {
  const { today } = useNow();
  const rows = useTable('pay_periods');
  const lessons = useTable('lessons');
  const transactions = useTable('transactions');
  return useMemo(() => buildPeriods(rows, lessons, transactions, today), [rows, lessons, transactions, today]);
}

export function useMedia(query: string): boolean {
  const list = useMemo(() => window.matchMedia(query), [query]);
  return useSyncExternalStore(
    (listener) => {
      list.addEventListener('change', listener);
      return () => list.removeEventListener('change', listener);
    },
    () => list.matches,
  );
}
