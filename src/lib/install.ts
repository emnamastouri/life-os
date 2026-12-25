import { useSyncExternalStore } from 'react';

/** Chrome and Edge announce that the app can be installed; other browsers only offer it in their menu. */
interface InstallPrompt extends Event {
  prompt(): Promise<void>;
}

interface State {
  prompt: InstallPrompt | null;
  isInstalled: boolean;
}

const standalone = window.matchMedia('(display-mode: standalone)');
let state: State = {
  prompt: null,
  isInstalled: standalone.matches || (navigator as { standalone?: boolean }).standalone === true,
};
const listeners = new Set<() => void>();
const set = (patch: Partial<State>): void => {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
};

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  set({ prompt: event as InstallPrompt });
});
window.addEventListener('appinstalled', () => set({ prompt: null, isInstalled: true }));

export const canInstall = (prompt: InstallPrompt | null): boolean => prompt !== null;

export async function installApp(): Promise<void> {
  const { prompt } = state;
  set({ prompt: null });
  await prompt?.prompt();
}

export const useInstall = (): State =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
