import { useEffect, useState } from 'react';
import { restoreBackup } from '@/data/backup';
import type { StoredRow } from '@/data/db';
import { useSession } from '@/data/hooks';
import { TABLES } from '@/data/schema';
import { store } from '@/data/store';
import { tr } from '@/lib/i18n';
import { count } from '@/lib/text';
import { toast } from './toast';
import { Button } from './ui';

/** After the first sign-in: offer to move what was typed without an account into the account. */
export function LocalDataBanner() {
  const { mode } = useSession();
  const [rows, setRows] = useState<StoredRow[]>([]);

  useEffect(() => {
    if (mode !== 'account') return setRows([]);
    let isActive = true;
    void store.peekScope('local').then((found) => {
      if (isActive) setRows(found.filter(({ row }) => !row.deleted));
    });
    return () => {
      isActive = false;
    };
  }, [mode]);

  if (rows.length === 0) return null;

  const move = async (): Promise<void> => {
    const tables = Object.fromEntries(
      TABLES.map((table) => [table, rows.filter((item) => item.table === table).map((item) => item.row)]),
    );
    restoreBackup(
      store,
      { format: 'life-os-backup', version: 1, exported_at: new Date().toISOString(), tables },
      'merge',
    );
    await store.forget('local');
    setRows([]);
    toast(tr('Données transférées dans ton compte', 'Data moved to your account'));
  };

  return (
    <section
      aria-label={tr('Données de cet appareil', 'Data on this device')}
      className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card border border-line-strong bg-surface px-5 py-3.5 shadow-soft"
    >
      <p className="min-w-0 flex-1 basis-64">
        {tr('Cet appareil garde ', 'This device holds ')}
        {count(rows.length, tr('élément saisi', 'item entered'), tr('éléments saisis', 'items entered'))}
        {tr(
          ' sans compte. Veux-tu les ajouter à ton compte ?',
          ' without an account. Do you want to add them to your account?',
        )}
      </p>
      <Button look="quiet" small onClick={() => setRows([])}>
        {tr('Plus tard', 'Later')}
      </Button>
      <Button look="primary" small onClick={() => void move()}>
        {tr('Transférer', 'Move them')}
      </Button>
    </section>
  );
}
