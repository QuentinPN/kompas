import { describe, expect, it } from 'vitest';
import {
  buildIndex,
  CATEGORIES,
  createLexiconSearch,
  MAX_PER_CATEGORY,
  searchIndex,
  type CategoryId,
  type CategoryResult,
} from './lexicon';

const items = CATEGORIES.find((c) => c.id === 'items')!;

// Entrées de `lexicon-*.json` (forme de scripts/data/lexicon.ts).
const row = (id: number, fr: string, en = `${fr} EN`) => ({
  id,
  n: { fr, en, es: `${fr} ES`, pt: `${fr} PT`, de: '' },
});
const file = (...frNames: string[]) => frNames.map((fr, i) => row(i + 1, fr));

const frNames = async (rows: unknown, query: string) =>
  searchIndex(await buildIndex(rows, items), 'fr', query).map((e) => e.names.fr);

describe('searchIndex', () => {
  it('ranks the exact name, then the start of the name, then the start of a word, then the rest', async () => {
    const rows = file('Larme du Bouftou', 'Bouftou Royal', 'Superbouftou', 'Bouftou', 'Bouf');
    expect(await frNames(rows, 'bouftou')).toEqual([
      'Bouftou',
      'Bouftou Royal',
      'Larme du Bouftou',
      'Superbouftou',
    ]);
  });

  it.each([
    ['bucheron', 'Bûcheron'],
    ['EPEE', 'Épée de Boisaille'],
    ['oeil', 'Œil de Kwoan'],
    ['chaloeil', 'Défi du Chalœil'],
  ])('%s finds %s regardless of case, accents and ligatures', async (query, name) => {
    expect(await frNames(file(name), query)).toEqual([name]);
  });

  it('searches the names of the chosen language only', async () => {
    const index = await buildIndex([row(1, 'Bouftou', 'Gobball')], items);
    expect(searchIndex(index, 'en', 'gobb')).toHaveLength(1);
    expect(searchIndex(index, 'fr', 'gobb')).toEqual([]);
  });

  it('keeps one entry per set of names and at most the per-category limit', async () => {
    expect(await frNames(file('Bouftou', 'Bouftou', 'Bouftou'), 'bouftou')).toHaveLength(1);
    const many = file(...Array.from({ length: 30 }, (_, i) => `Bouftou ${i}`));
    expect(await frNames(many, 'bouftou')).toHaveLength(MAX_PER_CATEGORY);
  });
});

function collect() {
  const results = new Map<CategoryId, CategoryResult>();
  return { results, onResult: (id: CategoryId, r: CategoryResult) => results.set(id, r) };
}

describe('createLexiconSearch', () => {
  it('reports a category whose file cannot be read and still searches the others', async () => {
    const { results, onResult } = collect();
    await createLexiconSearch(async (id) => {
      if (id === 'spells') throw new Error('missing');
      return file('Bouftou');
    }).search('fr', 'bouftou', onResult);
    expect(results.get('spells')).toEqual({ status: 'error' });
    expect(results.size).toBe(CATEGORIES.length);
    expect(results.get('breeds')?.status).toBe('ok');
  });

  it('stops an older search once a newer one starts', async () => {
    let release!: () => void;
    const firstLoad = new Promise<void>((resolve) => (release = resolve));
    let calls = 0;
    const search = createLexiconSearch(async () => {
      if (++calls === 1) await firstLoad;
      return file('Bouftou');
    });
    const older = collect();
    const olderDone = search.search('fr', 'bouf', older.onResult);
    const newer = collect();
    const newerDone = search.search('fr', 'bouftou', newer.onResult);
    release();

    expect(await olderDone).toBe(false);
    expect(await newerDone).toBe(true);
    expect(older.results.size).toBe(0);
    expect(newer.results.size).toBe(CATEGORIES.length);
  });
});
