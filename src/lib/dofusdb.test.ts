import { describe, expect, it, vi } from 'vitest';
import { cachedQuery, dofusdbGetAll } from './dofusdb';
import { createMemoryStore } from './platform/store';

// Ces tests exercent le client DofusDB avec un transport simulé : la source est réactivée ici.
vi.mock('./data_source', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./data_source')>()),
  DOFUSDB_DISABLED: false,
}));

const DAY = 24 * 60 * 60 * 1000;
const isNumbers = (v: unknown): v is number[] =>
  Array.isArray(v) && v.every((n) => typeof n === 'number');

describe('dofusdbGetAll', () => {
  it('collects every entry of a list longer than one page', async () => {
    // Comme l'API : au plus 50 entrées par page, quel que soit `$limit`.
    const all = Array.from({ length: 120 }, (_, i) => ({ id: i + 1 }));
    const getJson = async (url: string) => {
      const params = new URL(url).searchParams;
      const skip = Number(params.get('$skip'));
      const limit = Math.min(Number(params.get('$limit') ?? 10), 50);
      return { total: all.length, data: all.slice(skip, skip + limit) };
    };
    const items = await dofusdbGetAll('monsters', {}, (raw) => raw as { id: number }, getJson);
    expect(items.map((i) => i.id)).toEqual(all.map((i) => i.id));
  });
});

describe('cachedQuery', () => {
  const spec = (key: string, load: () => Promise<number[]>) => ({ key, load, isValid: isNumbers });

  it('serves a fresh entry without loading', async () => {
    const store = Promise.resolve(createMemoryStore());
    await cachedQuery(
      spec('fresh', async () => [1]),
      { store, now: () => 0 },
    );
    const load = vi.fn(async () => [2]);
    expect(await cachedQuery(spec('fresh', load), { store, now: () => 6 * DAY })).toEqual([1]);
    expect(load).not.toHaveBeenCalled();
  });

  it('serves a week-old entry at once, then stores and reports the reloaded data', async () => {
    const store = Promise.resolve(createMemoryStore());
    await cachedQuery(
      spec('stale', async () => [1]),
      { store, now: () => 0 },
    );
    const updated = new Promise<number[]>((resolve) =>
      cachedQuery(
        spec('stale', async () => [2]),
        { store, now: () => 8 * DAY, onUpdate: resolve },
      ).then((data) => expect(data).toEqual([1])),
    );
    expect(await updated).toEqual([2]);
    const load = vi.fn(async () => [3]);
    expect(await cachedQuery(spec('stale', load), { store, now: () => 9 * DAY })).toEqual([2]);
    expect(load).not.toHaveBeenCalled();
  });

  it('reloads when the stored entry fails validation', async () => {
    const memory = createMemoryStore();
    await memory.set('bad', { savedAt: 0, data: ['not a number'] });
    const data = await cachedQuery(
      spec('bad', async () => [4]),
      {
        store: Promise.resolve(memory),
        now: () => 1,
      },
    );
    expect(data).toEqual([4]);
  });
});
