import type { AuthError } from '@supabase/supabase-js';
import { tr } from '@/lib/i18n';
import { saveSettings } from './actions';
import { loadArchive, removeArchiveCode, type ArchiveState } from './archive';
import { disablePush, sendReminders } from './push';
import { store } from './store';
import { remoteFor, supabase } from './supabase';
import { RefusedRows, syncOnce } from './sync';

/**
 * Who is using the app, and whether their data is up to date.
 * An account that signed in once on this device opens instantly, even offline: only the sync needs a live session.
 */

export type SyncState = 'local' | 'idle' | 'syncing' | 'offline' | 'signed-out' | 'error';

export interface Session {
  ready: boolean;
  mode: 'none' | 'local' | 'account';
  email: string | null;
  /** The person followed a "forgotten password" link and must choose a new one. */
  recovering: boolean;
  sync: SyncState;
  syncError: string | null;
  lastSync: number | null;
  /** Why the reminders could not be prepared. The data itself is synchronised. */
  reminderError: string | null;
  /** The automatic archive; null when there is none, undefined when we could not ask yet. */
  archive: ArchiveState | null | undefined;
}

const MODE_KEY = 'lifeos:mode';
const ACCOUNT_KEY = 'lifeos:account';

export const isConfigured = supabase !== null;

let state: Session = {
  ready: false,
  mode: 'none',
  email: null,
  recovering: false,
  sync: 'local',
  syncError: null,
  lastSync: null,
  reminderError: null,
  archive: undefined,
};
const listeners = new Set<() => void>();
/** The account whose session is valid right now, or null. */
let liveUser: string | null = null;
let running: Promise<void> | null = null;
let again = false;
/** Given when the account was created; becomes a setting once we know that there are none on the server. */
let firstName = '';
let timer: ReturnType<typeof setTimeout> | undefined;

function set(patch: Partial<Session>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

export const getSession = (): Session => state;
export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function readKey(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeKey(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Private browsing: the choice is simply asked again next time.
  }
}

function readAccount(): { id: string; email: string } | null {
  try {
    const value = JSON.parse(readKey(ACCOUNT_KEY) ?? 'null') as { id?: unknown; email?: unknown } | null;
    return value && typeof value.id === 'string' ? { id: value.id, email: String(value.email ?? '') } : null;
  } catch {
    return null;
  }
}

// -- synchronisation ---------------------------------------------------------

export async function syncNow(): Promise<void> {
  if (!supabase || state.mode !== 'account') return;
  if (!liveUser) {
    set({ sync: navigator.onLine ? 'signed-out' : 'offline' });
    return;
  }
  if (!navigator.onLine) {
    set({ sync: 'offline' });
    return;
  }
  if (running) {
    again = true;
    return running;
  }
  const remote = remoteFor(supabase, liveUser);
  set({ sync: 'syncing' });
  running = syncOnce(store, remote)
    .then(async () => {
      set({ sync: 'idle', syncError: null, lastSync: Date.now() });
      if (firstName && store.list('settings').length === 0) saveSettings({ name: firstName });
      firstName = '';
      if (Date.now() - archiveCheck > 3_600_000) void refreshArchive().catch(() => undefined);
      const problem = await sendReminders().catch((error: unknown) =>
        error instanceof Error ? error.message : String(error),
      );
      const reminderError = typeof problem === 'string' && navigator.onLine ? problem : null;
      if (reminderError !== state.reminderError) set({ reminderError });
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      const isNetwork = /fetch|network|load failed/i.test(message);
      if (isNetwork) set({ sync: 'offline', syncError: null });
      else
        set({
          sync: 'error',
          syncError:
            error instanceof RefusedRows
              ? tr(`Refusé par le serveur. ${message}`, `Refused by the server. ${message}`)
              : message,
        });
    })
    .finally(() => {
      running = null;
      if (again) {
        again = false;
        void syncNow();
      }
    });
  return running;
}

let archiveCheck = 0;

export async function refreshArchive(): Promise<void> {
  archiveCheck = Date.now();
  set({ archive: await loadArchive() });
}

export async function stopArchive(): Promise<void> {
  if (liveUser) await removeArchiveCode(liveUser);
  set({ archive: null });
}

function syncSoon(delay = 1200): void {
  if (state.mode !== 'account') return;
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), delay);
}

// -- accounts ----------------------------------------------------------------

let opening: Promise<void> = Promise.resolve();

/** Open an account once, even when several events ask for it at the same time. */
function openAccount(id: string, email: string): Promise<void> {
  opening = opening.then(async () => {
    if (state.mode === 'account' && store.scope === id) return;
    await store.open(id);
    writeKey(ACCOUNT_KEY, JSON.stringify({ id, email }));
    writeKey(MODE_KEY, null);
    set({ mode: 'account', email, ready: true, sync: 'idle', syncError: null, lastSync: null });
  });
  return opening;
}

export async function chooseLocalMode(): Promise<void> {
  await store.open('local');
  writeKey(MODE_KEY, 'local');
  set({ mode: 'local', email: null, ready: true, sync: 'local' });
  // Ask the browser not to clean this data when the disk is full.
  void navigator.storage?.persist?.().catch(() => false);
}

export function leaveLocalMode(): void {
  writeKey(MODE_KEY, null);
  set({ mode: 'none' });
}

export async function start(): Promise<void> {
  store.onLocalChange(() => syncSoon());

  if (!supabase) {
    await chooseLocalMode();
    return;
  }

  const known = readAccount();
  if (known) await openAccount(known.id, known.email);
  else if (readKey(MODE_KEY) === 'local') await chooseLocalMode();

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') set({ recovering: true });
    const user = session?.user;
    if (user) {
      liveUser = user.id;
      firstName = String(user.user_metadata?.first_name ?? '');
      // Supabase asks not to wait for its own functions inside this callback: continue just after.
      setTimeout(() => {
        void openAccount(user.id, user.email ?? '').then(() => syncNow());
      });
    } else {
      liveUser = null;
      if (state.mode === 'account') set({ sync: navigator.onLine ? 'signed-out' : 'offline' });
    }
    if (event === 'INITIAL_SESSION') set({ ready: true });
  });

  window.addEventListener('online', () => syncSoon(300));
  window.addEventListener('offline', () => state.mode === 'account' && set({ sync: 'offline' }));
  document.addEventListener('visibilitychange', () => syncSoon(document.hidden ? 0 : 200));
  setInterval(() => !document.hidden && void syncNow(), 120_000);
}

function explain({ code = '', message }: AuthError): string {
  const is = (codes: string, words: RegExp): boolean => codes.split(' ').includes(code) || words.test(message);
  if (is('invalid_credentials', /invalid login/i))
    return tr('E-mail ou mot de passe incorrect.', 'Wrong email or password.');
  if (is('email_not_confirmed', /not confirmed/i))
    return tr(
      "Cette adresse n'est pas encore confirmée : ouvre le lien reçu par e-mail.",
      'This address is not confirmed yet: open the link you received by email.',
    );
  if (is('user_already_exists email_exists', /already registered/i)) return KNOWN_ADDRESS;
  if (is('signup_disabled', /signups? not allowed/i))
    return tr('Les inscriptions sont fermées sur ce site.', 'Registrations are closed on this site.');
  if (is('email_address_not_authorized', /not authorized/i))
    return tr(
      "Supabase n'envoie pas d'e-mail à cette adresse : utilise celle de ton compte Supabase, ou désactive « Confirm email » (voir le README).",
      'Supabase does not send emails to this address: use the one of your Supabase account, or turn off “Confirm email” (see the README).',
    );
  if (is('over_email_send_rate_limit', /email rate limit/i))
    return tr(
      "Trop d'e-mails demandés : Supabase en envoie deux par heure. Réessaie dans une heure.",
      'Too many emails: Supabase sends two per hour. Try again in an hour.',
    );
  if (is('over_request_rate_limit', /rate limit|too many/i))
    return tr('Trop de tentatives. Réessaie dans quelques minutes.', 'Too many attempts. Try again in a few minutes.');
  if (is('same_password', /different from the old/i))
    return tr("Choisis un mot de passe différent de l'ancien.", 'Choose a password different from the old one.');
  if (is('weak_password', /should be at least|weak/i))
    return tr('Mot de passe trop court ou trop simple.', 'This password is too short or too simple.');
  if (is('email_address_invalid', /invalid (format|email)|email address .* invalid/i))
    return tr("Cette adresse e-mail n'est pas valide.", 'This email address is not valid.');
  if (/fetch|network/i.test(message))
    return tr(
      'Serveur injoignable. Vérifie ta connexion Internet.',
      'The server cannot be reached. Check your internet connection.',
    );
  return message;
}

const KNOWN_ADDRESS = tr(
  'Un compte existe déjà avec cette adresse : connecte-toi.',
  'This address already has an account: sign in.',
);

/** Links in e-mails come back to this page. */
const homePage = (): string => `${location.origin}${location.pathname}`;

/** The functions below return an error message, or null when it worked. */
export async function signIn(email: string, password: string): Promise<string | null> {
  if (!supabase) return tr("Supabase n'est pas configuré.", 'Supabase is not configured.');
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return explain(error);
  liveUser = data.user.id;
  await openAccount(data.user.id, data.user.email ?? email);
  void syncNow();
  return null;
}

/** Create an account. With "Confirm email" on, Supabase first sends a link: `isWaiting` is then true. */
export async function signUp(
  email: string,
  password: string,
  name: string,
): Promise<{ problem: string | null; isWaiting: boolean }> {
  if (!supabase)
    return { problem: tr("Supabase n'est pas configuré.", 'Supabase is not configured.'), isWaiting: false };
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: homePage(), data: { first_name: name } },
  });
  if (error) return { problem: explain(error), isWaiting: false };
  // Supabase does not say that an address is taken: it answers with a user who has no way to sign in.
  if (data.user?.identities?.length === 0) return { problem: KNOWN_ADDRESS, isWaiting: false };
  if (!data.session || !data.user) return { problem: null, isWaiting: true };
  liveUser = data.user.id;
  await openAccount(data.user.id, data.user.email ?? email);
  firstName = name;
  void syncNow();
  return { problem: null, isWaiting: false };
}

export async function askNewPassword(email: string): Promise<string | null> {
  if (!supabase) return tr("Supabase n'est pas configuré.", 'Supabase is not configured.');
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: homePage() });
  return error ? explain(error) : null;
}

export async function changePassword(password: string): Promise<string | null> {
  if (!supabase) return tr("Supabase n'est pas configuré.", 'Supabase is not configured.');
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return explain(error);
  set({ recovering: false });
  return null;
}

/** Sign out of this device and erase the copy kept on it. The data stays on the server. */
export async function signOut(): Promise<void> {
  const scope = store.scope;
  liveUser = null;
  await running?.catch(() => undefined);
  await disablePush().catch(() => undefined);
  await supabase?.auth.signOut({ scope: 'local' }).catch(() => undefined);
  await store.forget(scope).catch(() => undefined);
  writeKey(ACCOUNT_KEY, null);
  archiveCheck = 0;
  set({
    mode: 'none',
    email: null,
    sync: 'local',
    syncError: null,
    lastSync: null,
    reminderError: null,
    archive: undefined,
  });
}
