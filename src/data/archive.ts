import { tr } from '@/lib/i18n';
import { publicConfig, supabase } from './supabase';

/**
 * A private GitHub repository copies all the data by itself, several times a day (see the folder "archive").
 * The app only creates the code that gives it access, and watches the date of the last copy.
 */
export interface ArchiveState {
  createdAt: string;
  /** Null until the first copy. */
  savedAt: string | null;
}

const DAY = 86_400_000;

/** Three copies a day are planned: after four days without any, something is wrong. */
export function isArchiveLate({ createdAt, savedAt }: ArchiveState, now = Date.now()): boolean {
  return now - Date.parse(savedAt ?? createdAt) > 4 * DAY;
}

const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

function explain(error: { code?: string; message: string }): Error {
  // The database was created before the archive existed.
  if (error.code === '42P01' || error.code === 'PGRST205')
    return new Error(
      tr(
        'Il manque une table dans Supabase : exécute de nouveau le fichier supabase/schema.sql (tes données ne changent pas).',
        'A table is missing in Supabase: run the file supabase/schema.sql again (your data does not change).',
      ),
    );
  return new Error(error.message || tr('Serveur injoignable', 'The server cannot be reached'));
}

/** Null when the archive was never set up. */
export async function loadArchive(): Promise<ArchiveState | null> {
  const { data, error } = await supabase!.from('archive_access').select('created_at, last_saved_at').limit(1);
  if (error) throw explain(error);
  const row = data[0] as { created_at: string; last_saved_at: string | null } | undefined;
  return row ? { createdAt: row.created_at, savedAt: row.last_saved_at } : null;
}

/** A new code replaces the previous one. It is shown once: the server only knows its hash. */
export async function createArchiveCode(): Promise<string> {
  const code = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  const code_hash = [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  const row = { code_hash, created_at: new Date().toISOString(), last_saved_at: null };
  const { error } = await supabase!.from('archive_access').upsert(row, { onConflict: 'user_id' });
  if (error) throw explain(error);
  // One text to copy instead of three.
  return base64url(new TextEncoder().encode(JSON.stringify({ ...publicConfig, code })));
}

export async function removeArchiveCode(userId: string): Promise<void> {
  const { error } = await supabase!.from('archive_access').delete().eq('user_id', userId);
  if (error) throw explain(error);
}
