import { today } from '@/lib/dates';
import { clearScope, loadMeta, loadRows, saveMeta, saveRows, type StoredRow } from './db';
import { blankFields, cleanRow, TABLES, type AnyRow, type Fields, type TableName, type Tables } from './schema';

interface Entry {
  row: AnyRow;
  dirty: boolean;
}

export type Cursors = Partial<Record<TableName, string>>;

/** The storage used by the store. Tests replace it with an in-memory one. */
export interface Persistence {
  loadRows(scope: string): Promise<StoredRow[]>;
  saveRows(rows: StoredRow[]): Promise<void>;
  loadMeta<T>(key: string): Promise<T | undefined>;
  saveMeta(key: string, value: unknown): Promise<void>;
  clearScope(scope: string): Promise<void>;
}

const newer = (a: AnyRow, b: AnyRow): number => Date.parse(a.updated_at) - Date.parse(b.updated_at);

/**
 * All the data of the current account, in memory. Every change is written to the device straight away,
 * marked "dirty", then sent to the server by sync.ts.
 */
export class Store {
  scope = 'local';
  /** Why the device refuses to save, or null when all is well. */
  storageError: string | null = null;
  cursors: Cursors = {};

  private tables = new Map<TableName, Map<string, Entry>>();
  private snapshots = new Map<TableName, AnyRow[]>();
  private listeners = new Set<() => void>();
  private changeListeners = new Set<() => void>();
  private channel: BroadcastChannel | null = null;

  constructor(
    private persistence: Persistence = { loadRows, saveRows, loadMeta, saveMeta, clearScope },
    channelName: string | null = 'life-os',
  ) {
    this.reset();
    if (channelName && typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(channelName);
      this.channel.onmessage = (event: MessageEvent<StoredRow[]>) => this.mergeFromTab(event.data);
    }
  }

  // -- reading ---------------------------------------------------------------

  /** Visible rows. The same array is returned until the table changes, as React expects. */
  list<T extends TableName>(table: T): Tables[T][] {
    let rows = this.snapshots.get(table);
    if (!rows) {
      rows = [...this.map(table).values()].map((entry) => entry.row).filter((row) => !row.deleted);
      this.snapshots.set(table, rows);
    }
    return rows as Tables[T][];
  }

  get<T extends TableName>(table: T, id: string): Tables[T] | undefined {
    const row = this.map(table).get(id)?.row;
    return row && !row.deleted ? (row as Tables[T]) : undefined;
  }

  /** Same as get, but also finds deleted rows. */
  peek<T extends TableName>(table: T, id: string): Tables[T] | undefined {
    return this.map(table).get(id)?.row as Tables[T] | undefined;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Called only for changes made on this device, which need to be sent. */
  onLocalChange(listener: () => void): () => void {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  }

  // -- writing ---------------------------------------------------------------

  create<T extends TableName>(table: T, fields: Partial<Fields<T>>, id: string = crypto.randomUUID()): Tables[T] {
    const row = this.build(table, fields, id);
    this.write(table, [row]);
    return row;
  }

  /** Several rows in one write: an import may bring thousands of them. */
  createMany<T extends TableName>(table: T, list: Partial<Fields<T>>[]): Tables[T][] {
    const rows = list.map((fields) => this.build(table, fields, crypto.randomUUID()));
    this.write(table, rows);
    return rows;
  }

  removeMany(table: TableName, ids: string[]): void {
    const rows = ids.map((id) => this.peek(table, id)).filter((row) => row !== undefined);
    this.write(
      table,
      rows.map((row) => ({ ...row, deleted: true, updated_at: this.stampAfter(row) })),
    );
  }

  private build<T extends TableName>(table: T, fields: Partial<Fields<T>>, id: string): Tables[T] {
    // Some ids are derived (see ids.ts): the row may exist already, deleted by an "undo".
    const previous = this.peek(table, id);
    const now = previous ? this.stampAfter(previous) : new Date().toISOString();
    return {
      id,
      created_at: now,
      updated_at: now,
      deleted: false,
      ...blankFields(table, today()),
      ...fields,
    } as unknown as Tables[T];
  }

  update<T extends TableName>(table: T, id: string, patch: Partial<Fields<T>>): void {
    const row = this.peek(table, id);
    if (row) this.write(table, [{ ...row, ...patch, updated_at: this.stampAfter(row) }]);
  }

  remove(table: TableName, id: string): void {
    this.setDeleted(table, id, true);
  }

  restore(table: TableName, id: string): void {
    this.setDeleted(table, id, false);
  }

  /** Write complete rows as changes made on this device. */
  write<T extends TableName>(table: T, rows: Tables[T][]): void {
    this.put(
      table,
      rows.map((row) => ({ row, dirty: true })),
    );
    for (const listener of this.changeListeners) listener();
  }

  private setDeleted(table: TableName, id: string, deleted: boolean): void {
    const row = this.peek(table, id);
    if (row) this.write(table, [{ ...row, deleted, updated_at: this.stampAfter(row) }]);
  }

  /** Now, or just after the previous version when the clock of another device runs ahead. */
  stampAfter(row: AnyRow): string {
    return new Date(Math.max(Date.now(), Date.parse(row.updated_at) + 1)).toISOString();
  }

  // -- synchronisation -------------------------------------------------------

  dirtyRows<T extends TableName>(table: T): Tables[T][] {
    return [...this.map(table).values()].filter((entry) => entry.dirty).map((entry) => entry.row as Tables[T]);
  }

  dirtyCount(): number {
    let total = 0;
    for (const table of TABLES) for (const entry of this.map(table).values()) if (entry.dirty) total++;
    return total;
  }

  /** Rows accepted by the server. A row edited again in the meantime stays dirty. */
  markSent(table: TableName, rows: AnyRow[]): void {
    const sent: Entry[] = [];
    for (const row of rows) {
      const current = this.map(table).get(row.id);
      if (current && current.row.updated_at === row.updated_at) sent.push({ row: current.row, dirty: false });
    }
    this.put(table, sent);
  }

  /** Merge rows coming from the server: the most recent version wins. */
  receive(table: TableName, values: unknown[]): void {
    const accepted: Entry[] = [];
    for (const value of values) {
      const row = cleanRow(table, value);
      if (!row) continue;
      const current = this.map(table).get(row.id);
      if (!current || newer(row, current.row) > 0) accepted.push({ row, dirty: false });
      else if (current.dirty && newer(row, current.row) === 0) accepted.push({ row: current.row, dirty: false });
    }
    this.put(table, accepted);
  }

  async saveCursors(scope: string, cursors: Cursors): Promise<void> {
    if (scope !== this.scope) return;
    this.cursors = cursors;
    await this.guard(this.persistence.saveMeta(`${scope}:cursors`, cursors));
  }

  // -- accounts --------------------------------------------------------------

  /** Load the data stored on this device for an account, or for the local mode. */
  async open(scope: string): Promise<void> {
    let rows: StoredRow[] = [];
    let cursors: Cursors = {};
    this.storageError = null;
    try {
      rows = await this.persistence.loadRows(scope);
      cursors = (await this.persistence.loadMeta<Cursors>(`${scope}:cursors`)) ?? {};
    } catch (error) {
      this.fail(error);
    }
    this.reset();
    this.scope = scope;
    this.cursors = cursors;
    for (const { table, row, dirty } of rows) {
      const clean = TABLES.includes(table) ? cleanRow(table, row) : null;
      if (clean) this.map(table).set(clean.id, { row: clean, dirty });
    }
    this.emit();
  }

  /** Rows of another account stored on this device, without opening it. */
  async peekScope(scope: string): Promise<StoredRow[]> {
    try {
      return await this.persistence.loadRows(scope);
    } catch {
      return [];
    }
  }

  async forget(scope: string): Promise<void> {
    await this.persistence.clearScope(scope);
    if (scope !== this.scope) return;
    this.reset();
    this.cursors = {};
    this.emit();
  }

  // -- internals -------------------------------------------------------------

  private map(table: TableName): Map<string, Entry> {
    return this.tables.get(table)!;
  }

  private reset(): void {
    this.tables = new Map(TABLES.map((table) => [table, new Map<string, Entry>()]));
    this.snapshots.clear();
  }

  private put(table: TableName, entries: Entry[], broadcast = true): void {
    if (entries.length === 0) return;
    const map = this.map(table);
    const stored: StoredRow[] = entries.map(({ row, dirty }) => ({
      scope: this.scope,
      table,
      id: row.id,
      row,
      dirty,
    }));
    for (const entry of entries) map.set(entry.row.id, entry);
    this.snapshots.delete(table);
    this.emit();
    if (!broadcast) return;
    void this.guard(this.persistence.saveRows(stored));
    this.channel?.postMessage(stored);
  }

  /** Another tab changed something: it already saved it, so only the memory needs an update. */
  private mergeFromTab(rows: StoredRow[]): void {
    for (const { scope, table, row, dirty } of rows) {
      if (scope !== this.scope) continue;
      const current = this.map(table).get(row.id);
      const gap = current ? newer(row, current.row) : 1;
      if (gap > 0 || (gap === 0 && current!.dirty && !dirty)) this.put(table, [{ row, dirty }], false);
    }
  }

  private async guard(work: Promise<void>): Promise<void> {
    try {
      await work;
      if (this.storageError) {
        this.storageError = null;
        this.emit();
      }
    } catch (error) {
      this.fail(error);
    }
  }

  private fail(error: unknown): void {
    this.storageError = error instanceof Error ? error.message : String(error);
    this.emit();
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }
}

export const store = new Store();
