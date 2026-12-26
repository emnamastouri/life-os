import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeBackup, readBackup, restoreBackup } from '@/data/backup';
import { cleanRow } from '@/data/schema';
import { Store } from '@/data/store';
import { RefusedRows, syncOnce } from '@/data/sync';
import { FakeServer, memory } from './helpers';

const device = async (storage = memory()): Promise<Store> => {
  const store = new Store(storage, null);
  await store.open('user');
  return store;
};
const titles = (store: Store): string[] =>
  store
    .list('tasks')
    .map((task) => task.title)
    .sort();

describe('sync between devices', () => {
  let server: FakeServer;
  let phone: Store;
  let laptop: Store;
  beforeEach(async () => {
    server = new FakeServer();
    phone = await device();
    laptop = await device();
  });

  it('sends a new row to the other device', async () => {
    phone.create('tasks', { title: 'Relire le chapitre 2' });
    await syncOnce(phone, server);
    await syncOnce(laptop, server);
    expect(titles(laptop)).toEqual(['Relire le chapitre 2']);
    expect(phone.dirtyCount() + laptop.dirtyCount()).toBe(0);
  });

  it('keeps the most recent change when both devices edited the same row', async () => {
    const { id } = phone.create('tasks', { title: 'v1' });
    await syncOnce(phone, server);
    await syncOnce(laptop, server);
    laptop.update('tasks', id, { title: 'ancienne' });
    await new Promise((resolve) => setTimeout(resolve, 5));
    phone.update('tasks', id, { title: 'récente' });
    await syncOnce(phone, server);
    await syncOnce(laptop, server);
    await syncOnce(phone, server);
    expect(titles(phone)).toEqual(['récente']);
    expect(titles(laptop)).toEqual(['récente']);
  });

  it('propagates deletions, and undo', async () => {
    const { id } = phone.create('tasks', { title: 'À supprimer' });
    await syncOnce(phone, server);
    await syncOnce(laptop, server);
    laptop.remove('tasks', id);
    await syncOnce(laptop, server);
    await syncOnce(phone, server);
    expect(titles(phone)).toEqual([]);
    phone.restore('tasks', id);
    await syncOnce(phone, server);
    await syncOnce(laptop, server);
    expect(titles(laptop)).toEqual(['À supprimer']);
  });

  it('keeps changes made offline, even after the app is closed', async () => {
    const storage = memory();
    const first = await device(storage);
    server.offline = true;
    first.create('tasks', { title: 'Dans le métro' });
    await expect(syncOnce(first, server)).rejects.toThrow();
    const reopened = await device(storage);
    expect(reopened.dirtyCount()).toBe(1);
    server.offline = false;
    await syncOnce(reopened, server);
    await syncOnce(laptop, server);
    expect(titles(laptop)).toEqual(['Dans le métro']);
  });

  it('does not lose an edit made while the row is being sent', async () => {
    const { id } = phone.create('tasks', { title: 'v1' });
    const push = server.push.bind(server);
    vi.spyOn(server, 'push').mockImplementationOnce(async (table, rows) => {
      await push(table, rows);
      phone.update('tasks', id, { title: 'v2' });
    });
    await syncOnce(phone, server);
    expect(phone.dirtyCount()).toBe(1);
    await syncOnce(phone, server);
    await syncOnce(laptop, server);
    expect(titles(laptop)).toEqual(['v2']);
  });

  it('sends the other rows when the server refuses one', async () => {
    server.forbidden = 'mauvaise';
    phone.create('tasks', { title: 'bonne 1' });
    phone.create('tasks', { title: 'mauvaise' });
    phone.create('tasks', { title: 'bonne 2' });
    await expect(syncOnce(phone, server)).rejects.toBeInstanceOf(RefusedRows);
    await syncOnce(laptop, server);
    expect(titles(laptop)).toEqual(['bonne 1', 'bonne 2']);
    expect(phone.dirtyCount()).toBe(1);
  });

  it('receives more rows than one page', async () => {
    for (let i = 0; i < 1005; i++) phone.create('media', { title: `Film ${i}` });
    await syncOnce(phone, server);
    await syncOnce(laptop, server);
    expect(laptop.list('media')).toHaveLength(1005);
  });

  it('downloads the image of a vision once, and again only when it changes', async () => {
    const image = 'data:image/webp;base64,UklGRg==';
    const visions = Array.from({ length: 20 }, (_, n) => phone.create('visions', { words: `Rêve ${n}`, image }));
    await syncOnce(phone, server);
    expect(server.pushes).toBe(3);
    await syncOnce(laptop, server);
    expect(laptop.list('visions')).toHaveLength(20);
    expect(laptop.list('visions')[0]!.image).toBe(image);
    expect(server.reads).toBe(20);

    await syncOnce(laptop, server);
    await syncOnce(phone, server);
    expect(server.reads).toBe(20);

    phone.update('visions', visions[3]!.id, { done_on: '2027-01-05' });
    phone.remove('visions', visions[4]!.id);
    await syncOnce(phone, server);
    await syncOnce(laptop, server);
    expect(server.reads).toBe(22);
    expect(laptop.get('visions', visions[3]!.id)?.done_on).toBe('2027-01-05');
    expect(laptop.list('visions')).toHaveLength(19);
  });

  it('never writes the answer for one account into another', async () => {
    phone.create('tasks', { title: 'privé' });
    await syncOnce(phone, server);
    const pull = server.pull.bind(server);
    let switched: Promise<void> | undefined;
    vi.spyOn(server, 'pull').mockImplementation(async (...args) => {
      switched ??= laptop.open('someone-else');
      await switched;
      return pull(...args);
    });
    await expect(syncOnce(laptop, server)).rejects.toThrow();
    expect(titles(laptop)).toEqual([]);
  });
});

describe('backup', () => {
  it('restores everything after a loss', async () => {
    const store = await device();
    store.create('tasks', { title: 'Tâche', subtasks: [{ id: 'a', title: 'Étape', done: true }] });
    store.create('bills', { title: 'Internet', amount: 45.5, due_date: '2027-01-05' });
    const text = JSON.stringify(makeBackup(store));
    const fresh = await device();
    const { backup, total, ignored } = readBackup(text);
    expect([total, ignored]).toEqual([2, 0]);
    restoreBackup(fresh, backup, 'merge');
    expect(fresh.list('tasks')[0]?.subtasks[0]?.title).toBe('Étape');
    expect(fresh.list('bills')[0]?.amount).toBe(45.5);
    expect(fresh.dirtyCount()).toBe(2);
  });

  it('merge keeps the newer version and brings back deleted rows; replace goes back to the file', async () => {
    const store = await device();
    const a = store.create('tasks', { title: 'A' });
    const b = store.create('tasks', { title: 'B' });
    const { backup } = readBackup(JSON.stringify(makeBackup(store)));
    store.update('tasks', a.id, { title: 'A modifiée' });
    store.remove('tasks', b.id);
    store.create('tasks', { title: 'C' });
    restoreBackup(store, backup, 'merge');
    expect(titles(store)).toEqual(['A modifiée', 'B', 'C']);
    restoreBackup(store, backup, 'replace');
    expect(titles(store)).toEqual(['A', 'B']);
  });

  it('only keeps real images', () => {
    const id = crypto.randomUUID();
    const clean = (image: unknown) => cleanRow('visions', { id, words: 'Rêve', image })?.image;
    expect(clean('data:image/jpeg;base64,/9j/4AAQ')).toBe('data:image/jpeg;base64,/9j/4AAQ');
    for (const bad of [
      'https://example.org/a.jpg',
      'data:image/svg+xml;base64,PHN2Zz4=',
      'data:text/html;base64,PGI+',
      3,
    ]) {
      expect(clean(bad)).toBe('');
    }
    expect(clean(`data:image/webp;base64,${'A'.repeat(700_000)}`)).toBe('');
  });

  it('refuses other files and drops invalid rows', () => {
    expect(() => readBackup('bonjour')).toThrow(/JSON/);
    expect(() => readBackup('{"a":1}')).toThrow(/Life OS/);
    const { total, ignored } = readBackup(
      JSON.stringify({
        format: 'life-os-backup',
        version: 1,
        tables: {
          bills: [
            { id: 'not-an-id', due_date: '2027-01-01' },
            { id: crypto.randomUUID(), due_date: '2027-02-31' },
            { id: crypto.randomUUID(), due_date: '2027-02-28', amount: -5, extra: 'x' },
          ],
        },
      }),
    );
    expect([total, ignored]).toEqual([1, 2]);
  });
});
