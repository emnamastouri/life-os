import { createDecipheriv, createECDH, hkdfSync, verify, webcrypto } from 'node:crypto';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { store } from '@/data/store';
import { morningSummary, planReminders, type ReminderData } from '@/lib/reminders';

beforeEach(async () => {
  await store.open(crypto.randomUUID());
});
afterEach(() => vi.unstubAllGlobals());

const data = (): ReminderData => ({
  events: store.list('events'),
  tasks: store.list('tasks'),
  bills: store.list('bills'),
  milestones: store.list('milestones'),
  meetings: store.list('meetings'),
});

describe('what to send', () => {
  const now = new Date('2027-01-04T08:00:00');
  const both = { morning: '07:30', before: 30 };

  it('says nothing when there is nothing to say', () => {
    expect(planReminders(data(), both, now)).toEqual([]);
  });

  it('warns before each timed event, never for the past', () => {
    store.create('events', {
      title: 'TD',
      date: '2026-12-28',
      start_time: '08:15',
      end_time: '10:00',
      location: 'Salle B12',
      repeat: 'weekly',
      exdates: ['2027-01-11'],
    });
    store.create('events', { title: 'Séminaire', date: '2027-01-06', all_day: true });
    const plan = planReminders(data(), { morning: null, before: 30 }, now);
    // On the 4th at 08:00, the reminder of 07:45 has passed. The 11th is cancelled.
    expect(plan.map((row) => row.send_at)).toEqual(
      ['2027-01-18', '2027-01-25', '2027-02-01'].map((day) => new Date(`${day}T07:45:00`).toISOString()),
    );
    expect(plan[0]).toMatchObject({ title: 'TD', body: '08:15 à 10:00, Salle B12' });
  });

  it('gives the same ids everywhere, and a new one when the time changes', () => {
    const event = store.create('events', { title: 'Cours', date: '2027-01-05', start_time: '14:00' });
    const first = planReminders(data(), { morning: null, before: 30 }, now);
    expect(planReminders(data(), { morning: null, before: 30 }, new Date('2027-01-04T09:00:00'))).toEqual(first);
    store.update('events', event.id, { start_time: '15:00' });
    expect(planReminders(data(), { morning: null, before: 30 }, now)[0]!.id).not.toBe(first[0]!.id);
  });

  it('mentions a late task on its own only once', () => {
    store.create('tasks', { title: 'Oubliée', status: 'todo', due_date: '2027-01-05' });
    const plan = planReminders(data(), { morning: '07:30', before: null }, now);
    expect(plan.map((row) => row.body)).toEqual(['À faire : Oubliée', '1 tâche en retard']);
  });

  it('sums up the day', () => {
    const day = '2027-01-05';
    store.create('events', { title: 'Cours', date: day, start_time: '14:00', end_time: '15:00' });
    store.create('tasks', { title: 'Corriger', status: 'todo', due_date: day });
    store.create('tasks', { title: 'Vieille tâche', status: 'todo', due_date: '2027-01-02' });
    store.create('tasks', { title: 'Finie', status: 'done', due_date: day });
    store.create('bills', { title: 'Internet', amount: 45, due_date: '2027-01-08' });
    store.create('bills', { title: 'Eau', amount: 45, due_date: '2027-01-07' });
    store.create('milestones', { title: 'Article', kind: 'submission', status: 'doing', due_date: '2027-01-12' });
    store.create('milestones', { title: 'Envoyé', kind: 'submission', status: 'submitted', due_date: '2027-01-12' });
    store.create('meetings', { date: '2027-01-06', people: 'Encadrant' });
    expect(morningSummary(data(), day)).toBe(
      [
        '1 rendez-vous dès 14:00 : Cours',
        'Réunion demain avec Encadrant',
        'À faire : Corriger',
        'Facture Internet dans 3 jours',
        'Article dans 7 jours',
        '1 tâche en retard',
      ].join('\n'),
    );
    const plan = planReminders(data(), { morning: '07:30', before: null }, now);
    expect(plan[0]).toMatchObject({ title: 'Mardi 5 janvier', send_at: new Date(`${day}T07:30:00`).toISOString() });
  });
});

/* -- the Edge Function, with a fake Deno, database and push service --------------------------------- */

type Fn = typeof import('../supabase/functions/reminders/index');
let fn: Fn;
let handle: (request: Request) => Promise<Response>;

const ENV: Record<string, string> = {
  SUPABASE_URL: 'https://project.test',
  SUPABASE_SECRET_KEYS: '{"default":"sb_secret_x"}',
};
const fakeDeno = {
  env: { get: (name: string) => ENV[name] },
  serve: (handler: typeof handle) => (handle = handler),
};

beforeAll(async () => {
  vi.stubGlobal('Deno', fakeDeno);
  fn = await import('../supabase/functions/reminders/index');
});

const decode = (text: string) => Buffer.from(text, 'base64url');

/** What the phone does when it receives a message. */
function decrypt(message: Uint8Array, privateKey: Buffer, auth: Buffer): string {
  const all = Buffer.from(message);
  const [salt, sender, content] = [all.subarray(0, 16), all.subarray(21, 86), all.subarray(86)];
  const phone = createECDH('prime256v1');
  phone.setPrivateKey(privateKey);
  const info = Buffer.concat([Buffer.from('WebPush: info\0'), phone.getPublicKey(), sender]);
  const secret = Buffer.from(hkdfSync('sha256', phone.computeSecret(sender), auth, info, 32));
  const key = Buffer.from(hkdfSync('sha256', secret, salt, 'Content-Encoding: aes128gcm\0', 16));
  const iv = Buffer.from(hkdfSync('sha256', secret, salt, 'Content-Encoding: nonce\0', 12));
  const decipher = createDecipheriv('aes-128-gcm', key, iv);
  decipher.setAuthTag(content.subarray(-16));
  const text = Buffer.concat([decipher.update(content.subarray(0, -16)), decipher.final()]);
  expect(text.at(-1)).toBe(2);
  return text.subarray(0, -1).toString();
}

describe('push message', () => {
  it('matches the example of RFC 8291', async () => {
    const publicKey = decode('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8');
    const jwk = {
      kty: 'EC',
      crv: 'P-256',
      d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
      x: publicKey.subarray(1, 33).toString('base64url'),
      y: publicKey.subarray(33).toString('base64url'),
    };
    const curve = { name: 'ECDH', namedCurve: 'P-256' };
    const keys = {
      privateKey: await webcrypto.subtle.importKey('jwk', jwk, curve, false, ['deriveBits']),
      publicKey: await webcrypto.subtle.importKey('raw', publicKey, curve, true, []),
    } as CryptoKeyPair;
    const message = await fn.encrypt(
      'When I grow up, I want to be a watermelon',
      {
        p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
        auth: 'BTBZMqHH6r4Tts7J_aSIgg',
      },
      { keys, salt: new Uint8Array(decode('DGv6ra1nlYgDCS1FRnbzlw')) },
    );
    expect(fn.toBase64Url(message)).toBe(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
    );
  });
});

describe('the function', () => {
  type Row = Record<string, unknown>;
  const phone = createECDH('prime256v1');
  phone.generateKeys();
  const auth = Buffer.alloc(16, 7);
  let config: Row;
  let reminders: Row[];
  let devices: Row[];
  let pushed: { url: string; headers: Headers; body: Uint8Array }[];
  let pushStatus: number;

  /** Just enough of the Supabase web API for this function. */
  async function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.hostname === 'push.test') {
      pushed.push({ url: request.url, headers: request.headers, body: new Uint8Array(await request.arrayBuffer()) });
      return new Response(null, { status: pushStatus });
    }
    if (url.pathname === '/auth/v1/user') {
      const isKnown = request.headers.get('authorization') === 'Bearer good';
      return Response.json(isKnown ? { id: 'u1', aud: 'authenticated' } : { msg: 'bad' }, {
        status: isKnown ? 200 : 401,
      });
    }
    expect(request.headers.get('apikey')).toBe('sb_secret_x');
    const table = url.pathname.replace('/rest/v1/', '');
    const patch = request.method === 'PATCH' ? ((await request.json()) as Row) : null;
    if (table === 'push_config') {
      if (patch && config.vapid_public === null) Object.assign(config, patch);
      return Response.json(config);
    }
    const eq = (name: string) => url.searchParams.get(name)?.replace('eq.', '');
    if (table === 'push_devices') {
      if (request.method === 'DELETE') devices = devices.filter((row) => row.endpoint !== eq('endpoint'));
      return Response.json(devices);
    }
    const now = url.searchParams.get('send_at')?.replace('lte.', '');
    const hit = reminders.filter((row) =>
      now ? row.sent_at === null && String(row.send_at) <= now : row.id === eq('id'),
    );
    for (const row of hit) Object.assign(row, patch);
    return Response.json(hit);
  }

  const call = (headers: Record<string, string>) =>
    handle(new Request('https://project.test/functions/v1/reminders', { method: 'POST', headers, body: '{}' }));
  const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

  beforeEach(() => {
    config = { cron_secret: 'secret', vapid_public: null, vapid_private: null, function_url: null };
    reminders = [];
    devices = [
      {
        user_id: 'u1',
        endpoint: 'https://push.test/phone',
        p256dh: phone.getPublicKey('base64url'),
        auth: auth.toString('base64url'),
      },
    ];
    pushed = [];
    pushStatus = 201;
    vi.stubGlobal('Deno', fakeDeno);
    vi.stubGlobal('fetch', fakeFetch);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('refuses strangers', async () => {
    expect((await call({})).status).toBe(401);
    expect((await call({ authorization: 'Bearer bad' })).status).toBe(401);
    expect((await call({ 'x-cron-secret': 'wrong!' })).status).toBe(401);
    expect(config.vapid_public).toBeNull();
  });

  it('creates its keys once, then sends what is due', async () => {
    const first = (await (await call({ authorization: 'Bearer good' })).json()) as { publicKey: string };
    const second = (await (await call({ authorization: 'Bearer good' })).json()) as { publicKey: string };
    expect(second).toEqual(first);
    expect(decode(first.publicKey)).toHaveLength(65);
    expect(config.function_url).toBe('https://project.test/functions/v1/reminders');

    const base = { user_id: 'u1', sent_at: null, body: 'Salle B12', url: '#/planning', result: '' };
    reminders = [
      { ...base, id: 'due', send_at: ago(1), title: 'Cours à 14:00' },
      { ...base, id: 'old', send_at: ago(90), title: 'Trop tard' },
      { ...base, id: 'next', send_at: ago(-10), title: 'Plus tard' },
    ];
    expect(await (await call({ 'x-cron-secret': 'secret' })).json()).toEqual({ handled: 2 });
    expect(reminders.map((row) => row.result)).toEqual(['sent', 'too late', '']);
    expect(pushed).toHaveLength(1);
    expect(JSON.parse(decrypt(pushed[0]!.body, phone.getPrivateKey(), auth))).toEqual({
      id: 'due',
      title: 'Cours à 14:00',
      body: 'Salle B12',
      url: '#/planning',
    });

    // The signature is checked as Google or Apple would.
    const [, token, key] = /^vapid t=(.+), k=(.+)$/.exec(pushed[0]!.headers.get('authorization')!)!;
    expect(key).toBe(first.publicKey);
    const [head, claims, signature] = token!.split('.');
    const jwk = {
      kty: 'EC',
      crv: 'P-256',
      x: decode(key!).subarray(1, 33).toString('base64url'),
      y: decode(key!).subarray(33).toString('base64url'),
    };
    expect(
      verify(
        'sha256',
        Buffer.from(`${head}.${claims}`),
        { key: jwk, format: 'jwk', dsaEncoding: 'ieee-p1363' },
        decode(signature!),
      ),
    ).toBe(true);
    expect(JSON.parse(decode(claims!).toString())).toMatchObject({
      aud: 'https://push.test',
      sub: 'https://project.test',
    });

    await call({ 'x-cron-secret': 'secret' });
    expect(pushed).toHaveLength(1);
  });

  it('forgets a phone that is gone, and tries again after a failure', async () => {
    await call({ authorization: 'Bearer good' });
    const row = { id: 'a', user_id: 'u1', sent_at: null, send_at: ago(1), title: 'T', body: '', url: '', result: '' };
    reminders = [{ ...row }];
    pushStatus = 503;
    await call({ 'x-cron-secret': 'secret' });
    expect(reminders[0]).toMatchObject({ sent_at: null, result: 'retry' });
    pushStatus = 403;
    await call({ 'x-cron-secret': 'secret' });
    expect(reminders[0]).toMatchObject({ result: 'refused 403' });
    pushStatus = 410;
    reminders = [{ ...row }];
    await call({ 'x-cron-secret': 'secret' });
    expect([reminders[0]!.result, devices.length]).toEqual(['no device', 0]);
  });
});
