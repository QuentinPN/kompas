import { describe, expect, it, vi } from 'vitest';
import { HttpError } from '../platform/http';
import {
  CATEGORIES,
  createLexiconSearch,
  namePattern,
  rankEntries,
  type CategoryId,
  type CategoryResult,
} from './lexicon';

// Ces tests exercent le client DofusDB avec un transport simulé : la source est réactivée ici.
vi.mock('../data_source', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../data_source')>()),
  DOFUSDB_DISABLED: false,
}));

const items = CATEGORIES.find((c) => c.id === 'items')!;

const names = (fr: string, en = `${fr} EN`) => ({ fr, en, es: `${fr} ES`, pt: `${fr} PT`, de: '' });
const page = (...frNames: string[]) => ({
  total: frNames.length,
  data: frNames.map((fr, i) => ({ id: i + 1, name: names(fr) })),
});

describe('namePattern', () => {
  it.each([
    ['bucheron', 'Bûcheron'],
    ['EPEE', 'Épée de Boisaille'],
    ['oeil', 'Œil de Kwoan'],
    ['chaloeil', 'Défi du Chalœil'],
    ['jalato', 'Jalató Real'],
  ])('%s finds %s regardless of case, accents and ligatures', (query, name) => {
    expect(new RegExp(namePattern(query)).test(name)).toBe(true);
  });

  it('treats regex metacharacters as plain text', () => {
    const pattern = new RegExp(namePattern('(x.'));
    expect(pattern.test('Sort (x.)')).toBe(true);
    expect(pattern.test('Sort (xy')).toBe(false);
  });
});

describe('rankEntries', () => {
  it('puts the exact name first, then names starting with the query', () => {
    const raw = page('Larme du Bouftou', 'Bouftou Royal', 'Bouftou');
    const ranked = rankEntries(raw, items, 'fr', 'bouftou').map((e) => e.names.fr);
    expect(ranked).toEqual(['Bouftou', 'Bouftou Royal', 'Larme du Bouftou']);
  });

  it('keeps one entry per set of names', () => {
    const raw = page('Bouftou', 'Bouftou', 'Bouftou');
    expect(rankEntries(raw, items, 'fr', 'bouftou')).toHaveLength(1);
  });
});

/** Réponses par chemin d'API ; `urls` garde les requêtes faites. */
function fakeApi(respond: (path: string) => Promise<unknown> = async () => page()) {
  const urls: string[] = [];
  const getJson = (url: string) => {
    urls.push(url);
    return respond(new URL(url).pathname.slice(1));
  };
  return { urls, getJson };
}

function collect() {
  const results = new Map<CategoryId, CategoryResult>();
  return { results, onResult: (id: CategoryId, r: CategoryResult) => results.set(id, r) };
}

describe('createLexiconSearch', () => {
  it('reports a failing category and still searches the others', async () => {
    const api = fakeApi(async (path) => {
      if (path === 'spells') throw new HttpError(400);
      return page('Bouftou');
    });
    const { results, onResult } = collect();
    await createLexiconSearch(api.getJson).search('fr', 'bouftou', onResult);
    expect(results.get('spells')).toEqual({ status: 'error' });
    expect(results.size).toBe(CATEGORIES.length);
    expect(results.get('breeds')?.status).toBe('ok');
  });

  it('finds the exact name even when it is beyond the first page of matches', async () => {
    const api = fakeApi(async (path) => {
      if (path !== 'items') return page();
      const url = api.urls.at(-1) as string;
      // Filtre sans `[$search]` : demande du nom exact.
      if (url.includes('slug.fr=')) return page('Eau');
      return { total: 1029, data: page("Eau d'Ébène", 'Bateau').data };
    });
    const { results, onResult } = collect();
    await createLexiconSearch(api.getJson).search('fr', 'eau', onResult);
    const found = results.get('items');
    expect(found?.status === 'ok' && found.entries[0]?.names.fr).toBe('Eau');
  });

  it('stops an older search once a newer one starts', async () => {
    let release!: () => void;
    const firstRequest = new Promise<void>((resolve) => (release = resolve));
    let calls = 0;
    const api = fakeApi(async () => {
      if (++calls === 1) await firstRequest;
      return page('Bouftou');
    });
    const search = createLexiconSearch(api.getJson);
    const older = collect();
    const olderDone = search.search('fr', 'bouf', older.onResult);
    const newer = collect();
    const newerDone = search.search('fr', 'bouftou', newer.onResult);
    release();

    expect(await olderDone).toBe(false);
    expect(await newerDone).toBe(true);
    expect(older.results.size).toBe(0);
    expect(api.urls).toHaveLength(1 + CATEGORIES.length);
  });

  it('answers a repeated query from memory, but not the same text in another language', async () => {
    const api = fakeApi(async () => page('Bouftou'));
    const search = createLexiconSearch(api.getJson);
    await search.search('fr', 'Bouftou', () => {});
    const afterFirst = api.urls.length;

    await search.search('fr', 'bouftou ', () => {});
    expect(api.urls).toHaveLength(afterFirst);

    await search.search('en', 'bouftou', () => {});
    expect(api.urls).toHaveLength(afterFirst * 2);
  });
});
