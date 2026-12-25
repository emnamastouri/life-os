import { downloadText } from '@/lib/download';
import { tr } from '@/lib/i18n';
import { cleanRow, TABLES, type AnyRow, type TableName } from './schema';
import type { Store } from './store';

const FORMAT = 'life-os-backup';

export interface Backup {
  format: typeof FORMAT;
  version: 1;
  exported_at: string;
  tables: Partial<Record<TableName, AnyRow[]>>;
}

export function makeBackup(store: Store): Backup {
  return {
    format: FORMAT,
    version: 1,
    exported_at: new Date().toISOString(),
    tables: Object.fromEntries(TABLES.map((table) => [table, store.list(table)])),
  };
}

/** Check a file before touching anything. Throws a readable message when it is not a backup. */
export function readBackup(text: string): { backup: Backup; total: number; ignored: number } {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error(tr("Ce fichier n'est pas un fichier JSON valide.", 'This is not a valid JSON file.'));
  }
  const file = value as Partial<Backup> | null;
  if (typeof file !== 'object' || file?.format !== FORMAT || typeof file.tables !== 'object' || !file.tables) {
    throw new Error(tr("Ce fichier n'est pas une sauvegarde Life OS.", 'This file is not a Life OS backup.'));
  }
  if (file.version !== 1)
    throw new Error(
      tr(
        "Cette sauvegarde vient d'une version plus récente de l'application.",
        'This backup comes from a newer version of the app.',
      ),
    );

  let total = 0;
  let ignored = 0;
  const tables: Backup['tables'] = {};
  for (const table of TABLES) {
    const rows = file.tables[table];
    if (!Array.isArray(rows)) continue;
    const clean = rows.map((row) => cleanRow(table, row)).filter((row): row is AnyRow => row !== null && !row.deleted);
    ignored += rows.length - clean.length;
    total += clean.length;
    tables[table] = clean;
  }
  return { backup: { ...(file as Backup), tables }, total, ignored };
}

/**
 * merge: add what is missing or was deleted, and keep the most recent version of the rest.
 * replace: go back exactly to the content of the file.
 */
export function restoreBackup(store: Store, backup: Backup, mode: 'merge' | 'replace'): number {
  let changed = 0;
  for (const table of TABLES) {
    const incoming = backup.tables[table] ?? [];
    const writes: AnyRow[] = [];
    for (const row of incoming) {
      const current = store.peek(table, row.id);
      const isOlder = current && Date.parse(row.updated_at) <= Date.parse(current.updated_at);
      if (mode === 'merge' && current && !current.deleted && isOlder) continue;
      writes.push({ ...row, updated_at: current ? store.stampAfter(current) : new Date().toISOString() });
    }
    if (mode === 'replace') {
      const kept = new Set(incoming.map((row) => row.id));
      for (const row of store.list(table)) {
        if (!kept.has(row.id)) writes.push({ ...row, deleted: true, updated_at: store.stampAfter(row) });
      }
    }
    if (writes.length > 0) store.write(table, writes as never);
    changed += writes.length;
  }
  return changed;
}

export function downloadBackup(store: Store): void {
  const name = `life-os-backup-${new Date().toISOString().slice(0, 10)}.json`;
  downloadText(name, JSON.stringify(makeBackup(store), null, 2), 'application/json');
}
