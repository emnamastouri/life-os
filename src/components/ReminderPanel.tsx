import { Bell, BellOff, Send } from 'lucide-react';
import { useState } from 'react';
import { saveSettings } from '@/data/actions';
import { useSession, useSettings } from '@/data/hooks';
import { canPush, disablePush, enablePush, isPushOn, testReminder } from '@/data/push';
import { syncNow } from '@/data/session';
import { tr } from '@/lib/i18n';
import { Field } from './fields';
import { toast } from './toast';
import { Button, Panel } from './ui';

const DELAYS = [5, 10, 15, 30, 45, 60, 120];

/** Reminders that arrive on the phone when the app is closed. */
export function ReminderPanel() {
  const session = useSession();
  const { reminders } = useSettings();
  const [isOn, setIsOn] = useState(() => canPush() && isPushOn());
  const [busy, setBusy] = useState<'on' | 'off' | 'test' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (name: 'on' | 'off' | 'test', work: () => Promise<void>): Promise<void> => {
    setBusy(name);
    setError(null);
    try {
      await work();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
    }
    setBusy(null);
    setIsOn(isPushOn());
  };

  const isAccount = session.mode === 'account';
  const isBlocked = canPush() && Notification.permission === 'denied';

  return (
    <Panel title={tr('Rappels sur le téléphone', 'Reminders on your phone')}>
      <div className="grid gap-4 px-4 pb-5 sm:px-5">
        {!isAccount ? (
          <p className="text-ink-2">
            {tr(
              "Un résumé le matin et une alerte avant chaque rendez-vous, même quand l'application est fermée. Il faut d'abord un compte synchronisé avec Supabase.",
              'A summary in the morning and an alert before each appointment, even when the app is closed. You need a synchronised account first.',
            )}
          </p>
        ) : !canPush() ? (
          <p className="text-ink-2">
            {tr(
              "Ce navigateur ne reçoit pas de notifications. Sur iPhone, installe d'abord l'application (Partager, puis « Sur l'écran d'accueil »), ouvre-la depuis son icône et reviens ici.",
              'This browser cannot receive notifications. On iPhone, install the app first (Share, then “Add to Home Screen”), open it from its icon and come back here.',
            )}
          </p>
        ) : isBlocked ? (
          <p className="text-ink-2">
            {tr(
              'Les notifications sont bloquées pour ce site. Autorise-les dans les réglages du navigateur ou du téléphone, puis recharge la page.',
              'Notifications are blocked for this site. Allow them in the settings of your browser or phone, then reload the page.',
            )}
          </p>
        ) : (
          <>
            {!isOn && (
              <>
                <p className="text-ink-2">
                  {tr(
                    "Un résumé le matin et une alerte avant chaque rendez-vous, même quand l'application est fermée. À activer sur chaque appareil qui doit les recevoir.",
                    'A summary in the morning and an alert before each appointment, even when the app is closed. Turn them on on every device that should receive them.',
                  )}
                </p>
                <Button
                  look="primary"
                  icon={Bell}
                  className="justify-self-start"
                  disabled={busy !== null}
                  onClick={() =>
                    void run('on', async () => {
                      await enablePush();
                      if (!reminders) saveSettings({ reminders: { morning: '07:30', before: 30 } });
                      await syncNow();
                      toast(tr('Rappels activés sur cet appareil', 'Reminders are on for this device'));
                    })
                  }
                >
                  {busy === 'on'
                    ? tr('Activation…', 'Turning on…')
                    : tr('Activer sur cet appareil', 'Turn on for this device')}
                </Button>
              </>
            )}
            {isOn && reminders && (
              <>
                <div className="grid grid-cols-2 items-start gap-3">
                  <Field
                    label={tr('Résumé du matin', 'Morning summary')}
                    hint={tr('Vide : pas de résumé', 'Empty: no summary')}
                  >
                    {(control) => (
                      <input
                        {...control}
                        type="time"
                        className="field"
                        value={reminders.morning ?? ''}
                        onChange={(event) =>
                          saveSettings({ reminders: { ...reminders, morning: event.target.value || null } })
                        }
                      />
                    )}
                  </Field>
                  <Field label={tr('Avant un rendez-vous', 'Before an appointment')}>
                    {(control) => (
                      <select
                        {...control}
                        className="field"
                        value={reminders.before ?? ''}
                        onChange={(event) =>
                          saveSettings({
                            reminders: { ...reminders, before: event.target.value ? Number(event.target.value) : null },
                          })
                        }
                      >
                        <option value="">{tr('Aucun rappel', 'No reminder')}</option>
                        {DELAYS.map((minutes) => (
                          <option key={minutes} value={minutes}>
                            {minutes < 60
                              ? tr(`${minutes} min avant`, `${minutes} min before`)
                              : tr(`${minutes / 60} h avant`, `${minutes / 60} h before`)}
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    icon={Send}
                    disabled={busy !== null}
                    onClick={() =>
                      void run('test', async () => {
                        await testReminder();
                        toast(tr('Notification envoyée', 'Notification sent'));
                      })
                    }
                  >
                    {busy === 'test'
                      ? tr('Envoi, une minute au plus…', 'Sending, one minute at most…')
                      : tr('Tester', 'Test')}
                  </Button>
                  <Button
                    icon={BellOff}
                    disabled={busy !== null}
                    onClick={() =>
                      void run('off', async () => {
                        await disablePush();
                        toast(tr('Rappels désactivés sur cet appareil', 'Reminders are off for this device'));
                      })
                    }
                  >
                    {tr('Désactiver ici', 'Turn off here')}
                  </Button>
                </div>
              </>
            )}
          </>
        )}
        {(error ?? session.reminderError) && (
          <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2.5 wrap-anywhere text-bad">
            {error ?? session.reminderError}
          </p>
        )}
      </div>
    </Panel>
  );
}
