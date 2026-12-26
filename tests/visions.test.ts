import { beforeEach, describe, expect, it } from 'vitest';
import type { VisionRow } from '@/data/schema';
import { store } from '@/data/store';
import { buildScenes, sortVisions, weekFacts } from '@/lib/visions';

const add = (words: string, fields: Partial<VisionRow> = {}): VisionRow => ({
  ...store.create('visions', { words }),
  ...fields,
});
const words = (list: VisionRow[]): string[] => list.map((vision) => vision.words);

beforeEach(async () => {
  await store.open(`visions-${Math.random()}`);
});

describe('vision board', () => {
  it('puts the chosen ones first, then the latest', () => {
    const list = [
      add('ancien', { created_at: '2026-01-01T00:00:00Z' }),
      add('choisi', { created_at: '2025-01-01T00:00:00Z', pinned: true }),
      add('récent', { created_at: '2026-06-01T00:00:00Z' }),
    ];
    expect(words(sortVisions(list))).toEqual(['choisi', 'récent', 'ancien']);
  });

  it('starts with the whole board, then shows each vision once, in an order that changes', () => {
    const list = ['a', 'b', 'c', 'd'].map((name) => add(name));
    const order = (random: () => number): string[] =>
      buildScenes(list, random).map((scene) => (scene.kind === 'wall' ? 'wall' : scene.vision.words));
    expect(order(() => 0)[0]).toBe('wall');
    expect(
      order(() => 0)
        .slice(1)
        .sort(),
    ).toEqual(['a', 'b', 'c', 'd']);
    expect(order(() => 0)).not.toEqual(order(() => 0.99));
    expect(buildScenes(list.slice(0, 2)).map((scene) => scene.kind)).toEqual(['one', 'one']);
  });

  it('only says what was really done this week', () => {
    const nothing = { tasks: [], sessions: [], lessons: [] };
    expect(weekFacts('2027-02-03', nothing)).toBe('');
    // The week starts on Monday 1 February.
    const task = store.create('tasks', { title: 'x', status: 'done', done_at: '2027-02-02T10:00:00.000Z' });
    const old = store.create('tasks', { title: 'y', status: 'done', done_at: '2027-01-30T10:00:00.000Z' });
    const session = store.create('research_sessions', { date: '2027-02-01', minutes: 150 });
    const facts = weekFacts('2027-02-03', { ...nothing, tasks: [task, old], sessions: [session] });
    expect(facts).toBe('Cette semaine : 1 tâche terminée, 2 h 30 de recherche.');
  });
});
