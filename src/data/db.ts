import type { AnyRow, TableName } from './schema';

/**
 * Local copy of the data, in IndexedDB. One record per row, so two open tabs never overwrite each other's tables.
 * When the browser refuses IndexedDB, the app keeps working in memory and Settings shows a warning.
 */

export interface StoredRow {
  scope: string;
  table: TableName;
  id: string;
  row: AnyRow;
  /** Changed here and not sent to the server yet. */
  dirty: boolean;
}

const NAME = 'life-os';
let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      const rows = request.result.createObjectStore('rows', { keyPath: ['scope', 'table', 'id'] });
      rows.createIndex('scope', 'scope');
      request.result.createObjectStore('meta');
    };
    request.onsuccess = () => {
      const db = request.result;
      // Let a newer version of the app upgrade the database, and reopen after an unexpected close.
      db.onversionchange = () => {
        db.close();
        opening = null;
      };
      db.onclose = () => {
        opening = null;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch((error: unknown) => {
    opening = null;
    throw error;
  });
  return opening;
}

async function run<T>(
  stores: string[],
  mode: IDBTransactionMode,
  work: (transaction: IDBTransaction) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(stores, mode);
    const request = work(transaction);
    transaction.oncomplete = () => resolve(request ? request.result : undefined);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

export async function loadRows(scope: string): Promise<StoredRow[]> {
  const rows = await run<StoredRow[]>(['rows'], 'readonly', (t) => t.objectStore('rows').index('scope').getAll(scope));
  return rows ?? [];
}

export async function saveRows(rows: StoredRow[]): Promise<void> {
  if (rows.length === 0) return;
  await run(['rows'], 'readwrite', (t) => {
    const store = t.objectStore('rows');
    for (const row of rows) store.put(row);
  });
}

export async function loadMeta<T>(key: string): Promise<T | undefined> {
  return run<T>(['meta'], 'readonly', (t) => t.objectStore('meta').get(key));
}

export async function saveMeta(key: string, value: unknown): Promise<void> {
  await run(['meta'], 'readwrite', (t) => {
    t.objectStore('meta').put(value, key);
  });
}

/** Forget everything stored on this device for one account (or for the local mode). */
export async function clearScope(scope: string): Promise<void> {
  await run(['rows', 'meta'], 'readwrite', (t) => {
    const cursor = t.objectStore('rows').index('scope').openCursor(scope);
    cursor.onsuccess = () => {
      if (!cursor.result) return;
      cursor.result.delete();
      cursor.result.continue();
    };
    t.objectStore('meta').delete(`${scope}:cursors`);
  });
}
