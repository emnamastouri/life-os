import { CircleAlert, Cloud, CloudOff, HardDrive, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router';
import { usePendingCount, useSession, useStorageError } from '@/data/hooks';
import { syncNow } from '@/data/session';
import { tr } from '@/lib/i18n';
import { count } from '@/lib/text';
import { cx } from './ui';

/** Always tells the truth about where the data is. A click synchronises, or opens the page that helps. */
export function SyncStatus({ className }: { className?: string }) {
  const { mode, sync } = useSession();
  const pending = usePendingCount();
  const storageError = useStorageError();
  const navigate = useNavigate();

  let icon = Cloud;
  let text = tr('À jour', 'Up to date');
  let isProblem = false;
  let action = (): void => void syncNow();

  if (storageError) {
    [icon, text, isProblem] = [CircleAlert, tr("Rien n'est enregistré ici", 'Nothing is saved here'), true];
    action = () => void navigate('/reglages');
  } else if (mode === 'local') {
    [icon, text] = [HardDrive, tr('Sur cet appareil', 'On this device')];
    action = () => void navigate('/reglages');
  } else if (sync === 'signed-out') {
    [icon, text, isProblem] = [CircleAlert, tr('Reconnexion nécessaire', 'Please sign in again'), true];
    action = () => void navigate('/connexion');
  } else if (sync === 'error') {
    [icon, text, isProblem] = [CircleAlert, tr('Synchronisation en échec', 'Sync failed'), true];
    action = () => void navigate('/reglages');
  } else if (sync === 'offline') {
    [icon, text] = [
      CloudOff,
      pending > 0
        ? tr(`Hors ligne, ${count(pending, 'à envoyer', 'à envoyer')}`, `Offline, ${pending} to send`)
        : tr('Hors ligne', 'Offline'),
    ];
  } else if (sync === 'syncing') {
    [icon, text] = [RefreshCw, tr('Synchronisation', 'Syncing')];
  } else if (pending > 0) {
    [icon, text] = [Cloud, tr(`${pending} à envoyer`, `${pending} to send`)];
  }

  const Icon = icon;
  return (
    <button
      type="button"
      onClick={action}
      className={cx(
        'flex min-h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition-colors hover:bg-sunken',
        isProblem ? 'text-bad' : 'text-ink-2',
        className,
      )}
    >
      <Icon aria-hidden size={16} className={cx(icon === RefreshCw && 'spin')} />
      <span role="status">{text}</span>
    </button>
  );
}
