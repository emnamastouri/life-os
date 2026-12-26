import { tr } from '@/lib/i18n';
import { planReminders, type Reminder } from '@/lib/reminders';
import { readSettings } from './defaults';
import { deriveId } from './ids';
import { store } from './store';
import { supabase } from './supabase';

/**
 * Reminders on the phone. The app prepares them and Supabase sends them (supabase/reminders.sql and
 * supabase/functions/reminders), so that they arrive when the app is closed.
 */

/** Address of this device at its push service, kept while the reminders are on. */
const DEVICE_KEY = 'lifeos:push-device';
/** Fingerprint of the last list sent, to write only when something changed. */
const PLAN_KEY = 'lifeos:push-plan';

export const canPush = (): boolean =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export const isPushOn = (): boolean =>
  localStorage.getItem(DEVICE_KEY) !== null && Notification.permission === 'granted';

function explain(error: { code?: string; message: string }): Error {
  const isMissing = error.code === 'PGRST205' || error.code === '42P01';
  return new Error(
    isMissing
      ? tr(
          'Les tables des rappels manquent dans Supabase : exécute le fichier supabase/reminders.sql.',
          'The reminder tables are missing in Supabase: run the file supabase/reminders.sql.',
        )
      : error.message,
  );
}

async function readPublicKey(): Promise<string> {
  const { data, error } = await supabase!.functions.invoke<{ publicKey?: string }>('reminders', { body: {} });
  if (data?.publicKey) return data.publicKey;
  const context = (error as { context?: unknown } | null)?.context;
  const detail =
    context instanceof Response ? ((await context.json().catch(() => null)) as { error?: string } | null) : null;
  throw new Error(
    detail?.error
      ? tr(
          `La fonction « reminders » a répondu : ${detail.error}`,
          `The “reminders” function answered: ${detail.error}`,
        )
      : tr(
          'La fonction « reminders » ne répond pas. Vérifie qu’elle est bien publiée dans Supabase.',
          'The “reminders” function does not answer. Check that it is deployed in Supabase.',
        ),
  );
}

async function subscribe(): Promise<PushSubscription> {
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration)
    throw new Error(
      tr(
        "L'application n'est pas encore prête. Recharge la page, puis réessaie.",
        'The app is not ready yet. Reload the page and try again.',
      ),
    );
  const existing = await registration.pushManager.getSubscription();
  if (existing) return existing;
  const options = { userVisibleOnly: true, applicationServerKey: await readPublicKey() };
  return registration.pushManager.subscribe(options);
}

async function saveDevice(subscription: PushSubscription): Promise<void> {
  const { endpoint, keys } = subscription.toJSON();
  const device = { endpoint, p256dh: keys?.p256dh, auth: keys?.auth };
  const { error } = await supabase!.from('push_devices').upsert(device, { onConflict: 'user_id,endpoint' });
  if (error) throw explain(error);
  localStorage.setItem(DEVICE_KEY, endpoint!);
}

/** Must be called from a tap: phones refuse to ask for the permission otherwise. */
export async function enablePush(): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted')
    throw new Error(
      tr(
        "Les notifications n'ont pas été autorisées sur cet appareil.",
        'Notifications were not allowed on this device.',
      ),
    );
  // A subscription left by another project or an old key could never receive anything: start afresh.
  const registration = await navigator.serviceWorker.getRegistration();
  await (await registration?.pushManager.getSubscription())?.unsubscribe();
  await saveDevice(await subscribe());
}

export async function disablePush(): Promise<void> {
  const endpoint = localStorage.getItem(DEVICE_KEY);
  localStorage.removeItem(DEVICE_KEY);
  localStorage.removeItem(PLAN_KEY);
  const registration = await navigator.serviceWorker?.getRegistration();
  await (await registration?.pushManager?.getSubscription())?.unsubscribe();
  if (endpoint) await supabase?.from('push_devices').delete().eq('endpoint', endpoint);
}

/** Phones sometimes renew their address: tell the server about the new one. */
async function refreshDevice(): Promise<void> {
  if (!canPush() || !isPushOn()) return;
  const subscription = await subscribe();
  if (subscription.endpoint !== localStorage.getItem(DEVICE_KEY)) await saveDevice(subscription);
}

/** Called after each sync: the server then knows every reminder of the coming weeks. */
export async function sendReminders(): Promise<void> {
  const settings = readSettings(store.list('settings')).reminders;
  if (!supabase || !settings) return;
  await refreshDevice();

  const now = new Date();
  const data = {
    events: store.list('events'),
    tasks: store.list('tasks'),
    bills: store.list('bills'),
    milestones: store.list('milestones'),
    meetings: store.list('meetings'),
    cycles: readSettings(store.list('settings')).cycle_alert ? store.list('cycles') : [],
  };
  const plan = planReminders(data, settings, now);
  const fingerprint = deriveId('plan', store.scope, JSON.stringify(plan));
  if (localStorage.getItem(PLAN_KEY) === fingerprint) return;

  const table = () => supabase!.from('reminders');
  const found = await table()
    .select('id, send_at, title, body, url')
    .is('sent_at', null)
    .gt('send_at', now.toISOString())
    .limit(1000);
  if (found.error) throw explain(found.error);
  const known = new Map((found.data as Reminder[]).map((row) => [row.id, row]));
  const wanted = new Set(plan.map((row) => row.id));
  const changed = plan.filter((row) => {
    const old = known.get(row.id);
    return !old || old.title !== row.title || old.body !== row.body || old.url !== row.url;
  });
  const extra = [...known.keys()].filter((id) => !wanted.has(id));
  for (let i = 0; i < extra.length; i += 100) {
    const { error } = await table()
      .delete()
      .in('id', extra.slice(i, i + 100));
    if (error) throw explain(error);
  }
  if (changed.length > 0) {
    const { error } = await table().upsert(changed, { onConflict: 'user_id,id' });
    if (error) throw explain(error);
  }
  localStorage.setItem(PLAN_KEY, fingerprint);
}

/** Goes the whole way: database, scheduled job, function, push service, phone. */
export async function testReminder(): Promise<void> {
  const id = crypto.randomUUID();
  // Without a date, the server uses its own clock: due at once.
  const reminder = {
    id,
    title: 'Life OS',
    body: tr('Les rappels fonctionnent.', 'Reminders are working.'),
    url: '#/reglages',
  };
  const { error } = await supabase!.from('reminders').insert(reminder);
  if (error) throw explain(error);
  // The job runs at the start of every minute.
  for (let i = 0; i < 24; i++) {
    await new Promise((resolve) => setTimeout(resolve, 4000));
    const { data } = await supabase!.from('reminders').select('sent_at, result').eq('id', id).maybeSingle();
    const result = data?.result as string | undefined;
    if (result === 'sent') return;
    if (result === 'no device')
      throw new Error(
        tr(
          "Cet appareil n'est plus inscrit. Désactive puis réactive les rappels.",
          'This device is no longer registered. Turn reminders off, then on again.',
        ),
      );
    if (result?.startsWith('refused'))
      throw new Error(
        tr(
          `Le service de notifications a refusé l'envoi (${result.slice(8)}).`,
          `The notification service refused the message (${result.slice(8)}).`,
        ),
      );
  }
  await supabase!.from('reminders').delete().eq('id', id);
  throw new Error(
    tr(
      "Rien n'est parti après une minute et demie. Vérifie dans Supabase que supabase/reminders.sql a été exécuté et que la vérification JWT de la fonction est désactivée.",
      'Nothing was sent after a minute and a half. Check in Supabase that supabase/reminders.sql was run and that JWT verification is off for the function.',
    ),
  );
}
