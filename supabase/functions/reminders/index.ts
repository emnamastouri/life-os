// Life OS: sends the reminders to the phones. Runs on Supabase (Edge Functions), see "Rappels" in the README.
//
// Two callers:
//   - the app, signed in, asks for the public key needed to subscribe a phone;
//   - the database, every minute when a reminder is due, asks to send it.
// "Verify JWT" must be off for this function: the database has no user token. Both callers are checked below.

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Promise<Response>): unknown;
};

type Bytes = Uint8Array<ArrayBuffer>;

interface Device {
  endpoint: string;
  p256dh: string;
  auth: string;
}

interface Reminder {
  id: string;
  user_id: string;
  send_at: string;
  title: string;
  body: string;
  url: string;
}

interface Vapid {
  publicKey: string;
  privateKey: JsonWebKey;
}

/** A reminder that could not leave within the hour is no longer useful. */
const TOO_LATE = 60 * 60_000;
/** Seconds during which the push service keeps a message for a phone that is off. */
const TTL = 4 * 60 * 60;

// -- encoding ----------------------------------------------------------------

const utf8 = (text: string): Bytes => new TextEncoder().encode(text) as Bytes;

export function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function fromBase64Url(text: string): Bytes {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function join(...parts: Uint8Array[]): Bytes {
  const all = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    all.set(part, offset);
    offset += part.length;
  }
  return all;
}

// -- web push: encryption (RFC 8291) and identification of the sender (RFC 8292) --------------------

async function hkdf(salt: Bytes, secret: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

/** Only the phone can read the result: not even Google or Apple, who carry it. */
export async function encrypt(
  text: string,
  device: Pick<Device, 'p256dh' | 'auth'>,
  // Always random, except in the test that checks the example of the RFC.
  fixed?: { keys: CryptoKeyPair; salt: Bytes },
): Promise<Bytes> {
  const curve = { name: 'ECDH', namedCurve: 'P-256' };
  const keys = fixed?.keys ?? ((await crypto.subtle.generateKey(curve, true, ['deriveBits'])) as CryptoKeyPair);
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const ownKey = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey));
  const phoneKey = fromBase64Url(device.p256dh);
  const shared = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: await crypto.subtle.importKey('raw', phoneKey, curve, false, []) },
    keys.privateKey,
    256,
  );
  const secret = await hkdf(
    fromBase64Url(device.auth),
    new Uint8Array(shared),
    join(utf8('WebPush: info\0'), phoneKey, ownKey),
    32,
  );
  const key = await crypto.subtle.importKey(
    'raw',
    await hkdf(salt, secret, utf8('Content-Encoding: aes128gcm\0'), 16),
    'AES-GCM',
    false,
    ['encrypt'],
  );
  const iv = await hkdf(salt, secret, utf8('Content-Encoding: nonce\0'), 12);
  // The byte 2 marks the end of the last (and only) block.
  const content = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(utf8(text), Uint8Array.of(2)));
  const blockSize = Uint8Array.of(0, 0, 16, 0);
  return join(salt, blockSize, Uint8Array.of(ownKey.length), ownKey, new Uint8Array(content));
}

export async function createVapid(): Promise<Vapid> {
  const keys = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  return {
    publicKey: toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey))),
    privateKey: await crypto.subtle.exportKey('jwk', keys.privateKey),
  };
}

/** Proves to the push service that the message comes from the site the phone subscribed to. */
export async function signFor(endpoint: string, vapid: Vapid, contact: string): Promise<string> {
  const part = (value: object): string => toBase64Url(utf8(JSON.stringify(value)));
  const exp = Math.floor(Date.now() / 1000) + 12 * 60 * 60;
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp, sub: contact })}`;
  const algorithm = { name: 'ECDSA', namedCurve: 'P-256' };
  const key = await crypto.subtle.importKey('jwk', vapid.privateKey, algorithm, false, ['sign']);
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf8(unsigned));
  return `vapid t=${unsigned}.${toBase64Url(new Uint8Array(signature))}, k=${vapid.publicKey}`;
}

// -- sending -------------------------------------------------------------------

type Outcome = 'sent' | 'gone' | 'retry' | `refused ${number}`;

async function pushTo(device: Device, reminder: Reminder, vapid: Vapid, contact: string): Promise<Outcome> {
  const { id, title, body, url } = reminder;
  try {
    const response = await fetch(device.endpoint, {
      method: 'POST',
      headers: {
        Authorization: await signFor(device.endpoint, vapid, contact),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(TTL),
        Urgency: 'high',
      },
      body: await encrypt(JSON.stringify({ id, title, body, url }), device),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return 'sent';
    // The app was removed from this phone, or the permission was taken back.
    if (response.status === 404 || response.status === 410) return 'gone';
    if (response.status === 429 || response.status >= 500) return 'retry';
    console.error('Push refused', response.status, await response.text());
    return `refused ${response.status}`;
  } catch (error) {
    console.error('Push service unreachable', error);
    return 'retry';
  }
}

async function sendDue(db: SupabaseClient, vapid: Vapid, contact: string): Promise<number> {
  const now = new Date();
  // Marked first, in a single step: two calls at the same moment never send the same reminder twice.
  const { data, error } = await db
    .from('reminders')
    .update({ sent_at: now.toISOString(), result: 'sending' })
    .is('sent_at', null)
    .lte('send_at', now.toISOString())
    .select('id, user_id, send_at, title, body, url');
  if (error) throw new Error(error.message);

  const reminders = (data ?? []) as Reminder[];
  const users = [...new Set(reminders.map((reminder) => reminder.user_id))];
  const found = await db.from('push_devices').select('user_id, endpoint, p256dh, auth').in('user_id', users);
  if (found.error) throw new Error(found.error.message);
  const devices = found.data as (Device & { user_id: string })[];

  await Promise.all(
    reminders.map(async (reminder) => {
      const finish = (patch: { result: string; sent_at?: null }) =>
        db.from('reminders').update(patch).eq('user_id', reminder.user_id).eq('id', reminder.id);
      if (now.getTime() - Date.parse(reminder.send_at) > TOO_LATE) return finish({ result: 'too late' });
      const own = devices.filter((device) => device.user_id === reminder.user_id);
      if (own.length === 0) return finish({ result: 'no device' });
      const outcomes = await Promise.all(own.map((device) => pushTo(device, reminder, vapid, contact)));
      const gone = own.filter((_, i) => outcomes[i] === 'gone').map((device) => device.endpoint);
      for (const endpoint of gone) await db.from('push_devices').delete().eq('endpoint', endpoint);
      if (outcomes.includes('sent')) return finish({ result: 'sent' });
      // Nothing left: try again in a minute, for one hour at most.
      if (outcomes.includes('retry')) return finish({ result: 'retry', sent_at: null });
      return finish({ result: outcomes.find((outcome) => outcome !== 'gone') ?? 'no device' });
    }),
  );
  return reminders.length;
}

// -- requests ------------------------------------------------------------------

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

function adminKey(): string {
  const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>;
  const key = keys.default ?? Object.values(keys)[0] ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!key) throw new Error('No secret key in the environment');
  return key;
}

interface Config {
  cron_secret: string;
  vapid_public: string | null;
  vapid_private: JsonWebKey | null;
}

Deno.serve(async (request) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers':
      request.headers.get('access-control-request-headers') ?? 'authorization, apikey, content-type, x-client-info',
    'Content-Type': 'application/json',
  };
  const answer = (status: number, body: object): Response => new Response(JSON.stringify(body), { status, headers });
  if (request.method === 'OPTIONS') return answer(200, {});

  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const db = createClient(url, adminKey(), { auth: { persistSession: false, autoRefreshToken: false } });
    const readConfig = async (): Promise<Config> => {
      const { data, error } = await db.from('push_config').select('cron_secret, vapid_public, vapid_private').single();
      if (error) throw new Error(`push_config: ${error.message}`);
      return data as Config;
    };
    let config = await readConfig();

    const secret = request.headers.get('x-cron-secret');
    if (secret !== null) {
      if (!sameText(secret, config.cron_secret)) return answer(401, { error: 'Wrong secret' });
      if (!config.vapid_public || !config.vapid_private) return answer(200, { handled: 0 });
      const vapid = { publicKey: config.vapid_public, privateKey: config.vapid_private };
      return answer(200, { handled: await sendDue(db, vapid, url) });
    }

    const token = request.headers.get('authorization')?.replace(/^Bearer /i, '') ?? '';
    const { data: auth } = await db.auth.getUser(token);
    if (!auth.user) return answer(401, { error: 'Sign in first' });
    if (!config.vapid_public) {
      const vapid = await createVapid();
      // If two phones subscribe at the same moment, the first key is kept.
      const { error } = await db
        .from('push_config')
        .update({
          vapid_public: vapid.publicKey,
          vapid_private: vapid.privateKey,
          function_url: `${url}/functions/v1/reminders`,
        })
        .is('vapid_public', null);
      if (error) throw new Error(error.message);
      config = await readConfig();
    }
    return answer(200, { publicKey: config.vapid_public });
  } catch (error) {
    console.error(error);
    return answer(500, { error: error instanceof Error ? error.message : String(error) });
  }
});
