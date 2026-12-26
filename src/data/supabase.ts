import { createClient, type PostgrestError, type SupabaseClient } from '@supabase/supabase-js';
import { tr } from '@/lib/i18n';
import { SPECS, type AnyRow, type TableName } from './schema';
import { ServerRefusal, type Remote, type RemoteRow } from './sync';

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

function connect(): SupabaseClient | null {
  if (!url || !key) return null;
  try {
    return createClient(url, key, {
      auth: {
        // The site shares its web address with the other pages of the same GitHub account: use our own name.
        storageKey: 'lifeos:auth',
        // Links in e-mails come back as "?code=...", which does not clash with the "#/page" addresses.
        flowType: 'pkce',
      },
    });
  } catch (error) {
    console.error(tr('Configuration Supabase invalide', 'Invalid Supabase configuration'), error);
    return null;
  }
}

/** Null when the two variables are missing: the app then runs in local mode. */
export const supabase = connect();

/** Both values are public: they are in the page that everyone downloads. */
export const publicConfig = { url, key };

/** Can a new account be created? The owner of the project may have closed registrations in Supabase. */
export async function isSignUpOpen(): Promise<boolean> {
  if (!supabase) return false;
  const response = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key! } });
  if (!response.ok) throw new Error(String(response.status));
  const settings = (await response.json()) as { disable_signup?: boolean };
  return settings.disable_signup !== true;
}

const columnsOf = (table: TableName): string[] => [
  'id',
  'created_at',
  'updated_at',
  'deleted',
  ...Object.keys(SPECS[table]),
];

function check(error: PostgrestError | null, status: number): void {
  if (!error) return;
  // 400/409/422: this data is refused. Anything else (network, expired session, paused project) can be tried again.
  if (status === 400 || status === 409 || status === 422) throw new ServerRefusal(error.message);
  throw new Error(error.message || tr('Serveur injoignable', 'The server cannot be reached'));
}

export function remoteFor(client: SupabaseClient, userId: string): Remote {
  return {
    async pull(table, since, offset, limit, headsOnly = false) {
      const columns = headsOnly ? ['id', 'updated_at'] : columnsOf(table);
      let query = client.from(table).select([...columns, 'synced_at'].join(','));
      if (since) query = query.gte('synced_at', since);
      const { data, error, status } = await query
        .order('synced_at')
        .order('id')
        .range(offset, offset + limit - 1);
      check(error, status);
      return (data ?? []) as unknown as RemoteRow[];
    },
    async read(table, ids) {
      const columns = [...columnsOf(table), 'synced_at'].join(',');
      const { data, error, status } = await client.from(table).select(columns).in('id', ids);
      check(error, status);
      return (data ?? []) as unknown as RemoteRow[];
    },
    async push(table, rows) {
      const columns = columnsOf(table);
      const payload = rows.map((row: AnyRow) => ({
        user_id: userId,
        ...Object.fromEntries(columns.map((column) => [column, (row as unknown as Record<string, unknown>)[column]])),
      }));
      const { error, status } = await client.from(table).upsert(payload, { onConflict: 'user_id,id' });
      check(error, status);
    },
  };
}
