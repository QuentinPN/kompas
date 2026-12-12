import { describe, expect, it, vi } from 'vitest';
import { createMemoryStore } from '../platform/store';
import memosFile from './boss_memos.json';
import { loadBosses, parseMemos } from './bosses';

// Ces tests exercent le client DofusDB avec un transport simulé : la source est réactivée ici.
vi.mock('../data_source', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../data_source')>()),
  DOFUSDB_DISABLED: false,
}));

describe('loadBosses', () => {
  it('keeps a missing stat as unknown, sorts by name and drops bosses without a French name', async () => {
    const data = [
      {
        id: 2,
        name: { fr: 'Wa Wabbit' },
        img: 'https://x/2.png',
        grades: [{ grade: 1, level: 50 }],
      },
      { id: 3, name: { en: 'No French' }, grades: [{ grade: 1, level: 1 }] },
      { id: 1, name: { fr: 'Bouftou Royal' }, grades: [{ grade: 1, level: 20, agility: 80 }] },
    ];
    const getJson = async () => ({ total: data.length, data });
    const bosses = await loadBosses({ getJson, store: Promise.resolve(createMemoryStore()) });
    expect(bosses.map((b) => b.name)).toEqual(['Bouftou Royal', 'Wa Wabbit']);
    expect(bosses[0]?.grades[0]).toMatchObject({ level: 20, agility: 80, wisdom: null });
    expect(bosses[1]?.img).toBe('https://x/2.png');
  });
});

describe('loadBosses with memos', () => {
  it('adds every monster that has a memo to the isBoss list, once each, sorted by name', async () => {
    const memoIds = Object.keys(memosFile.memos).map(Number);
    const shared = memoIds[0] as number;
    const monster = (id: number, name: string) => ({
      id,
      name: { fr: name },
      grades: [{ grade: 1 }],
    });
    const flagged = [monster(1, 'Zzz Boss'), monster(shared, 'Aaa Boss avec mémo')];
    // Comme l'API : au plus 50 entrées par page.
    const getJson = async (url: string) => {
      const params = new URL(url).searchParams;
      const ids = params.getAll('id[$in][]').map(Number);
      const all = params.has('isBoss') ? flagged : ids.map((id) => monster(id, `Mémo ${id}`));
      const skip = Number(params.get('$skip'));
      return { total: all.length, data: all.slice(skip, skip + 50) };
    };
    const bosses = await loadBosses({ getJson, store: Promise.resolve(createMemoryStore()) });
    const ids = bosses.map((b) => b.id);
    expect(new Set(ids)).toEqual(new Set([1, ...memoIds]));
    expect(ids).toHaveLength(new Set(ids).size);
    expect(bosses[0]?.name).toBe('Aaa Boss avec mémo');
    expect(bosses.at(-1)?.name).toBe('Zzz Boss');
  });
});

describe('parseMemos', () => {
  it('keeps well-formed memos without blank lines and skips malformed or empty entries', () => {
    const memos = parseMemos({
      source: 'test',
      memos: {
        '58': { name: 'Gelée', tap: ['Frapper en eau', '  '], warn: [], forbid: ['Le pousser'] },
        '59': { name: 'Ancien format', memo: 'Texte libre' },
        '60': { name: 'Liste invalide', tap: [3], warn: [], forbid: [] },
        '61': { name: 'Vide', tap: [], warn: [' '], forbid: [] },
        abc: { name: 'Id invalide', tap: ['x'], warn: [], forbid: [] },
      },
    });
    expect([...memos.keys()]).toEqual([58]);
    expect(memos.get(58)).toEqual({ tap: ['Frapper en eau'], warn: [], forbid: ['Le pousser'] });
  });
});

describe('loadBosses cache key', () => {
  it('does not serve a fresh cache built from a different set of memos', async () => {
    const store = Promise.resolve(createMemoryStore());
    const load = async (memoIds: number[]) => {
      vi.resetModules();
      vi.doMock('./boss_memos.json', () => ({
        default: { memos: Object.fromEntries(memoIds.map((id) => [id, {}])) },
      }));
      const { loadBosses: load } = await import('./bosses');
      const getJson = vi.fn(async () => ({ total: 0, data: [] }));
      await load({ getJson, store });
      return getJson.mock.calls.length;
    };
    expect(await load([10])).toBeGreaterThan(0);
    expect(await load([10])).toBe(0);
    expect(await load([10, 20])).toBeGreaterThan(0);
    vi.doUnmock('./boss_memos.json');
  });
});
