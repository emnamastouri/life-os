import { useEffect, useSyncExternalStore } from 'react';
import type { TableName } from '@/data/schema';
import { store } from '@/data/store';
import { tr } from '@/lib/i18n';
import { isCalm } from '@/lib/motion';
import { cx } from './ui';

interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
  isLeaving?: boolean;
}

let current: Toast | null = null;
let nextId = 1;
const listeners = new Set<() => void>();

function show(toast: Toast | null): void {
  current = toast;
  for (const listener of listeners) listener();
}

function hide(): void {
  if (!current || current.isLeaving) return;
  if (isCalm()) return show(null);
  const { id } = current;
  show({ ...current, isLeaving: true });
  setTimeout(() => current?.id === id && show(null), 170);
}

export function toast(text: string, undo?: () => void): void {
  show({ id: nextId++, text, action: undo && { label: tr('Annuler', 'Undo'), run: undo } });
}

/** Deleting never asks for a confirmation, because it can be undone. */
export function removeWithUndo(table: TableName, id: string, text: string): void {
  store.remove(table, id);
  toast(text, () => store.restore(table, id));
}

export function Toaster() {
  const shown = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
  useEffect(() => {
    if (!shown || shown.isLeaving) return;
    const id = setTimeout(hide, shown.action ? 7000 : 4000);
    return () => clearTimeout(id);
  }, [shown]);

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(6.75rem+env(safe-area-inset-bottom))] z-20 flex justify-center px-4 lg:bottom-6"
    >
      {shown && (
        <div
          key={shown.id}
          className={cx(
            'pointer-events-auto flex max-w-full items-center gap-2 rounded-2xl bg-ink py-1.5 ps-5 pe-2 font-medium text-bg shadow-pop',
            shown.isLeaving ? 'toast-out' : 'toast-in',
            !shown.action && 'pe-5',
          )}
        >
          <span className="min-w-0 py-1.5 wrap-anywhere">{shown.text}</span>
          {shown.action && (
            <button
              type="button"
              className="min-h-9 shrink-0 rounded-xl bg-bg/15 px-3.5 font-semibold transition-[background-color,scale] hover:bg-bg/25 active:scale-95"
              onClick={() => {
                shown.action?.run();
                hide();
              }}
            >
              {shown.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
