import type { Persistence } from '@/data/store';
import type { StoredRow } from '@/data/db';
import type { AnyRow, TableName } from '@/data/schema';
import { ServerRefusal, type Remote, type RemoteRow } from '@/data/sync';

/** A device whose storage lives in memory. */
export function memory(): Persistence {
  const rows = new Map<string, StoredRow>();
  const meta = new Map<string, unknown>();
  return {
    loadRows: async (scope) => structuredClone([...rows.values()].filter((row) => row.scope === scope)),
    saveRows: async (list) => {
      for (const row of list) rows.set(`${row.scope}|${row.table}|${row.id}`, structuredClone(row));
    },
    loadMeta: async <T>(key: string) => meta.get(key) as T | undefined,
    saveMeta: async (key, value) => void meta.set(key, structuredClone(value)),
    clearScope: async (scope) => {
      for (const [key, row] of rows) if (row.scope === scope) rows.delete(key);
      meta.delete(`${scope}:cursors`);
    },
  };
}

/** A server that behaves like supabase/schema.sql: the most recent change wins and every write is dated. */
export class FakeServer implements Remote {
  tables = new Map<TableName, Map<string, AnyRow & RemoteRow>>();
  offline = false;
  /** Rows with this title are refused, like a check constraint would do. */
  forbidden: string | null = null;
  pushes = 0;
  private clock = Date.now();

  async pull(table: TableName, since: string | null, offset: number, limit: number): Promise<RemoteRow[]> {
    if (this.offline) throw new Error('Failed to fetch');
    return structuredClone(
      [...(this.tables.get(table)?.values() ?? [])]
        .filter((row) => !since || row.synced_at >= since)
        .sort((a, b) => a.synced_at.localeCompare(b.synced_at) || a.id.localeCompare(b.id))
        .slice(offset, offset + limit),
    );
  }

  async push(table: TableName, rows: AnyRow[]): Promise<void> {
    if (this.offline) throw new Error('Failed to fetch');
    if (this.forbidden && rows.some((row) => 'title' in row && row.title === this.forbidden)) {
      throw new ServerRefusal('violates check constraint');
    }
    this.pushes++;
    const map = this.tables.get(table) ?? new Map<string, AnyRow & RemoteRow>();
    this.tables.set(table, map);
    for (const row of rows) {
      const old = map.get(row.id);
      const kept = old && Date.parse(row.updated_at) < Date.parse(old.updated_at) ? old : row;
      map.set(row.id, { ...structuredClone(kept), synced_at: new Date(++this.clock).toISOString() });
    }
  }
}
