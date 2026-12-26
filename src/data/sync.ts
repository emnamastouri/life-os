import { tr } from '@/lib/i18n';
import { TABLES, type AnyRow, type TableName } from './schema';
import type { Cursors, Store } from './store';

export interface RemoteRow {
  id: string;
  synced_at: string;
  updated_at?: string;
}

/** What the sync needs from a server. supabase.ts implements it; tests use a fake one. */
export interface Remote {
  /** Rows written on the server since `since`, oldest first. `headsOnly` leaves out everything but the id and dates. */
  pull(
    table: TableName,
    since: string | null,
    offset: number,
    limit: number,
    headsOnly?: boolean,
  ): Promise<RemoteRow[]>;
  /** These rows, complete. */
  read(table: TableName, ids: string[]): Promise<RemoteRow[]>;
  push(table: TableName, rows: AnyRow[]): Promise<void>;
}

/** The server refused some rows. The others were sent. */
export class RefusedRows extends Error {}

/** Raised by the server for its own reasons (as opposed to a network failure). */
export class ServerRefusal extends Error {}

const PAGE = 1000;
const BATCH = 200;
/**
 * Rows that carry an image. Every sync looks again at the latest rows (see OVERLAP): for these, it first compares the
 * dates, then only downloads what changed. They also travel in small groups.
 */
const HEAVY: ReadonlySet<TableName> = new Set(['visions']);
const HEAVY_BATCH = 8;
/** Ask again for the last two minutes, in case two devices were writing at the same moment. */
const OVERLAP = 120_000;

async function pullTable(store: Store, remote: Remote, table: TableName, cursor: string | undefined) {
  const since = cursor ? new Date(Date.parse(cursor) - OVERLAP).toISOString() : null;
  let last = cursor;
  for (let offset = 0; ; offset += PAGE) {
    const rows = await remote.pull(table, since, offset, PAGE, HEAVY.has(table));
    if (HEAVY.has(table)) await readNewer(store, remote, table, rows);
    else store.receive(table, rows);
    const latest = rows.at(-1)?.synced_at;
    if (latest && (!last || Date.parse(latest) > Date.parse(last))) last = latest;
    if (rows.length < PAGE) return last;
  }
}

async function readNewer(store: Store, remote: Remote, table: TableName, heads: RemoteRow[]): Promise<void> {
  const ids = heads
    .filter(({ id, updated_at }) => {
      const known = store.peek(table, id);
      return !known || !updated_at || Date.parse(updated_at) > Date.parse(known.updated_at);
    })
    .map(({ id }) => id);
  for (let i = 0; i < ids.length; i += HEAVY_BATCH) {
    store.receive(table, await remote.read(table, ids.slice(i, i + HEAVY_BATCH)));
  }
}

async function pushTable(store: Store, remote: Remote, table: TableName): Promise<string[]> {
  const refused: string[] = [];
  const rows = store.dirtyRows(table);
  const size = HEAVY.has(table) ? HEAVY_BATCH : BATCH;
  for (let i = 0; i < rows.length; i += size) {
    const batch = rows.slice(i, i + size);
    try {
      await remote.push(table, batch);
      store.markSent(table, batch);
    } catch (error) {
      if (!(error instanceof ServerRefusal)) throw error;
      // One bad row must not hold back the others: send them one by one.
      for (const row of batch) {
        try {
          await remote.push(table, [row]);
          store.markSent(table, [row]);
        } catch (single) {
          if (!(single instanceof ServerRefusal)) throw single;
          refused.push(`${table} : ${single.message}`);
        }
      }
    }
  }
  return refused;
}

/** Receive first, then send: a device that was offline learns about newer versions before it writes. */
export async function syncOnce(store: Store, remote: Remote): Promise<void> {
  const scope = store.scope;
  const cursors: Cursors = { ...store.cursors };
  const sameAccount = (): void => {
    if (store.scope !== scope)
      throw new Error(tr('Le compte a changé pendant la synchronisation.', 'The account changed during the sync.'));
  };
  await Promise.all(
    TABLES.map(async (table) => {
      const cursor = await pullTable(guarded(store, sameAccount), remote, table, cursors[table]);
      if (cursor) cursors[table] = cursor;
    }),
  );
  sameAccount();
  await store.saveCursors(scope, cursors);

  const refused = (
    await Promise.all(TABLES.map((table) => pushTable(guarded(store, sameAccount), remote, table)))
  ).flat();
  if (refused.length > 0) throw new RefusedRows(refused[0]);
}

/** Never write the answer for one account into another one opened in the meantime. */
function guarded(store: Store, check: () => void): Store {
  return new Proxy(store, {
    get(target, key) {
      if (key === 'receive' || key === 'markSent' || key === 'dirtyRows') check();
      const value: unknown = Reflect.get(target, key, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}
