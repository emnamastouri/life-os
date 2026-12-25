import { Archive, Copy, KeyRound, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createArchiveCode, isArchiveLate } from '@/data/archive';
import { useSession } from '@/data/hooks';
import { refreshArchive, stopArchive } from '@/data/session';
import { fullDay, toDay } from '@/lib/dates';
import { locale, tr } from '@/lib/i18n';
import { Dialog } from './Dialog';
import { Field } from './fields';
import { toast } from './toast';
import { Button, Panel } from './ui';

const moment = (date: string): string => {
  const at = new Date(date);
  const time = at.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  return `${fullDay(toDay(at))}${tr(' à ', ' at ')}${time}`;
};

/** Copies of the whole history, made by a private GitHub repository without anyone thinking about it. */
export function ArchivePanel() {
  const { mode, archive, sync } = useSession();
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<'renew' | 'stop' | null>(null);

  const run = async (work: () => Promise<void>): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
    }
    setBusy(false);
  };

  const canAsk = mode === 'account' && (sync === 'idle' || sync === 'syncing');
  useEffect(() => {
    if (canAsk) void run(refreshArchive);
  }, [canAsk]);

  const create = (): Promise<void> =>
    run(async () => {
      setCode(await createArchiveCode());
      await refreshArchive();
    });

  const stop = (): Promise<void> =>
    run(async () => {
      await stopArchive();
      setCode(null);
      toast(tr('Archive arrêtée', 'Archive stopped'));
    });

  const isLate = archive && isArchiveLate(archive);

  return (
    <Panel title={tr('Archive automatique', 'Automatic archive')}>
      <div className="grid gap-4 px-4 pb-5 sm:px-5">
        {!archive && (
          <p className="text-ink-2">
            {tr(
              "Trois fois par jour, un dépôt GitHub privé copie tout ton historique et garde chaque version, pendant des années, sans que tu aies à y penser. C'est gratuit.",
              'Three times a day, a private GitHub repository copies your whole history and keeps every version, for years, without you thinking about it. It is free.',
            )}{' '}
            {mode !== 'account' && tr("Il faut d'abord un compte.", 'You need an account first.')}
          </p>
        )}
        {archive === null && (
          <Button
            look="primary"
            icon={Archive}
            className="justify-self-start"
            disabled={busy}
            onClick={() => void create()}
          >
            {tr("Préparer l'archive", 'Set up the archive')}
          </Button>
        )}
        {archive && (
          <p className={isLate ? 'flex gap-2.5 rounded-lg bg-warn-soft px-3 py-2.5 text-warn' : undefined}>
            {isLate && <TriangleAlert aria-hidden size={19} className="mt-0.5 shrink-0" />}
            <span>
              {archive.savedAt
                ? tr('Dernière copie : ', 'Last copy: ') + moment(archive.savedAt)
                : tr('En attente de la première copie', 'Waiting for the first copy')}
              .{' '}
              {isLate &&
                tr(
                  "Les copies se sont arrêtées : ouvre l'onglet Actions de ton dépôt life-os-archive pour voir pourquoi.",
                  'The copies have stopped: open the Actions tab of your life-os-archive repository to see why.',
                )}
            </span>
          </p>
        )}
        {code && (
          <div className="grid gap-3 rounded-xl bg-sunken p-4">
            <Field
              label={tr('Code à coller dans GitHub', 'Code to paste into GitHub')}
              hint={tr(
                'Il ne sera plus affiché. Il permet de lire toutes tes données : ne le colle nulle part ailleurs.',
                'It will not be shown again. It can read all your data: do not paste it anywhere else.',
              )}
            >
              {(control) => (
                <input
                  {...control}
                  readOnly
                  className="field font-mono text-sm"
                  value={code}
                  onFocus={(event) => event.target.select()}
                />
              )}
            </Field>
            <Button
              icon={Copy}
              className="justify-self-start"
              onClick={() =>
                void navigator.clipboard.writeText(code).then(
                  () => toast(tr('Code copié', 'Code copied')),
                  () => toast(tr('Le navigateur a refusé la copie', 'The browser refused to copy')),
                )
              }
            >
              {tr('Copier', 'Copy')}
            </Button>
            <ol className="list-decimal space-y-1 ps-5 text-sm">
              <li>
                {tr(
                  'Dans ton dépôt privé life-os-archive : Settings, Secrets and variables, Actions, New repository secret.',
                  'In your private life-os-archive repository: Settings, Secrets and variables, Actions, New repository secret.',
                )}
              </li>
              <li>
                {tr('Nom : ', 'Name: ')}
                <strong className="font-semibold">ARCHIVE_CODE</strong>
                {tr('. Valeur : ce code.', '. Value: this code.')}
              </li>
              <li>{tr('Onglet Actions, « Archive », Run workflow.', 'Actions tab, “Archive”, Run workflow.')}</li>
            </ol>
          </div>
        )}
        {archive && (
          <div className="flex flex-wrap gap-2">
            <Button icon={KeyRound} disabled={busy} onClick={() => setAsking('renew')}>
              {tr('Nouveau code', 'New code')}
            </Button>
            <Button look="quiet" disabled={busy} onClick={() => setAsking('stop')}>
              {tr('Arrêter', 'Stop')}
            </Button>
          </div>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2.5 wrap-anywhere text-bad">
            {error}
          </p>
        )}
      </div>
      {asking && (
        <Dialog
          title={asking === 'renew' ? tr('Nouveau code', 'New code') : tr("Arrêter l'archive", 'Stop the archive')}
          onClose={() => setAsking(null)}
          footer={
            <Button
              look={asking === 'renew' ? 'primary' : 'danger'}
              onClick={() => {
                setAsking(null);
                if (asking === 'renew') void create();
                else void stop();
              }}
            >
              {asking === 'renew' ? tr('Créer un nouveau code', 'Create a new code') : tr('Arrêter', 'Stop')}
            </Button>
          }
        >
          <p>
            {asking === 'renew'
              ? tr(
                  "L'ancien code ne marchera plus : les copies reprendront quand tu auras remplacé ARCHIVE_CODE dans GitHub.",
                  'The old code will stop working: copies will resume once you have replaced ARCHIVE_CODE in GitHub.',
                )
              : tr(
                  'Ton historique ne sera plus copié. Les copies déjà faites restent dans ton dépôt GitHub.',
                  'Your history will no longer be copied. The copies already made stay in your GitHub repository.',
                )}
          </p>
        </Dialog>
      )}
    </Panel>
  );
}
