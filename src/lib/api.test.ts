import { afterEach, describe, expect, it, vi } from 'vitest';
import almanaxRaw from './__fixtures__/almanax_range.json';
import guideSample from './__fixtures__/guide_sample.json';
import guideMapped from './__fixtures__/guide_sample_mapped.json';
import listRaw from './__fixtures__/guides_list.json';
import {
  fetchAlmanax,
  fetchGuide,
  fetchGuides,
  toAlmanaxDays,
  toGuide,
  toGuideSummary,
  toParisDate,
} from './api';
import { HttpError, type HttpGetJson } from './platform/http';

/** Fake transport answering each call from a script of results or errors. */
function scripted(...results: (unknown | Error)[]) {
  const urls: string[] = [];
  const getJson: HttpGetJson = async (url) => {
    urls.push(url);
    const r = results[Math.min(urls.length, results.length) - 1];
    if (r instanceof Error) throw r;
    return r;
  };
  return { getJson, urls };
}

describe('toGuideSummary', () => {
  it('maps the live list payload', () => {
    const g = toGuideSummary(listRaw[0]);
    expect(g).toEqual({
      id: 1001,
      name: '[GP] Guide de test',
      status: 'gp',
      lang: 'fr',
      gameType: 'dofus',
      descriptionHtml: expect.stringContaining('auteur-test'),
      nodeImage: 'https://example.com/images/tree/0.png',
      likes: 0,
      dislikes: 0,
      downloads: 100,
      updatedAt: '2026-01-02T00:00:00.000000Z',
      author: 'auteur-test',
    });
  });

  it('tolerates missing optional fields', () => {
    const g = toGuideSummary({ id: 1, name: 'x', user: null, node_image: null });
    expect(g).toMatchObject({
      id: 1,
      author: null,
      nodeImage: null,
      downloads: 0,
      descriptionHtml: '',
    });
  });

  it('rejects a payload without id or name', () => {
    expect(() => toGuideSummary({ name: 'x' })).toThrow();
    expect(() => toGuideSummary(null)).toThrow();
  });
});

describe('toGuide', () => {
  it('maps the sample guide payload; steps without map have no position', () => {
    const g = toGuide(guideSample);
    expect(g.id).toBe(1001);
    expect(g.status).toBe('gp');
    expect(g.author).toBe('auteur-test');
    expect(g.steps).toHaveLength(3);
    expect(g.steps[0]?.id).toBe(9101);
    for (const s of g.steps) {
      expect(s).toMatchObject({ map: null, x: null, y: null });
      expect(s.html.length).toBeGreaterThan(0);
    }
    expect('downloads' in g).toBe(false);
  });

  it('keeps the coordinates of steps that have a map', () => {
    const [first] = toGuide(guideMapped).steps;
    expect(first).toMatchObject({ map: 'Monde-test', x: -10, y: -20 });
  });

  it.each([null, 'nomap', ''])('gives no position when map is %j even with coordinates', (map) => {
    const g = toGuide({
      id: 1,
      name: 'g',
      steps: [{ id: 2, map, pos_x: 3, pos_y: 4, web_text: 'a' }],
    });
    expect(g.steps[0]).toMatchObject({ map: null, x: null, y: null });
  });

  it('renders empty or absent steps and unknown values without throwing', () => {
    expect(toGuide({ id: 1, name: 'g', steps: [] }).steps).toEqual([]);
    expect(toGuide({ id: 1, name: 'g' }).steps).toEqual([]);
    const g = toGuide({
      id: 1,
      name: 'g',
      status: 'weird',
      steps: [{ id: 2, map: 'Douze', pos_x: 'a', pos_y: null, web_text: null }, 'junk'],
    });
    expect(g.steps).toHaveLength(1);
    expect(g.steps[0]).toMatchObject({ x: null, y: null, html: '' });
  });
});

describe('toAlmanaxDays', () => {
  it('maps the bonus and the offering of each day of a doduapi response', () => {
    // Réponse relevée sur api.dofusdu.de (2026-12-12 au 2026-12-13).
    const [first, second] = toAlmanaxDays(almanaxRaw);
    expect(first).toEqual({
      date: '2026-12-12',
      bonusName: 'Quête répétable',
      bonusText: expect.stringContaining('près des portes de Brâkmar'),
      offering: [
        {
          name: 'Potion de cité : Brâkmar',
          quantity: 3,
          imageUrl: 'https://api.dofusdu.de/dofus3/v1/img/item/12145-64.png',
        },
      ],
    });
    expect(second).toMatchObject({
      date: '2026-12-13',
      offering: [{ name: 'Dolomite', quantity: 30 }],
    });
  });

  it('drops a day without date or bonus, and keeps a day without offering', () => {
    const days = toAlmanaxDays([
      { bonus: { type: { name: 'B' } } },
      { date: '2026-12-14', tribute: {} },
      { date: '2026-12-15', bonus: { type: { name: 'B' }, description: 'd' } },
    ]);
    expect(days).toEqual([{ date: '2026-12-15', bonusName: 'B', bonusText: 'd', offering: [] }]);
  });
});

describe('toParisDate', () => {
  it('uses the Paris calendar day, not the UTC one', () => {
    expect(toParisDate(new Date('2026-12-10T23:30:00Z'))).toBe('2026-12-11');
    expect(toParisDate(new Date('2026-07-10T21:59:00Z'))).toBe('2026-07-10');
    expect(toParisDate(new Date('2026-07-10T22:00:00Z'))).toBe('2026-07-11');
  });
});

describe('fetch functions', () => {
  it('fetchGuides requests the status and drops malformed entries', async () => {
    const { getJson, urls } = scripted([...listRaw, { nope: 1 }]);
    const guides = await fetchGuides('gp', getJson);
    expect(urls).toEqual(['https://ganymede-app.com/api/v2/guides?status=gp']);
    expect(guides).toHaveLength(listRaw.length);
  });

  it('fetchGuide requests the guide by id', async () => {
    const { getJson, urls } = scripted(guideSample);
    expect((await fetchGuide(1001, getJson)).id).toBe(1001);
    expect(urls).toEqual(['https://ganymede-app.com/api/v2/guides/1001']);
  });

  it('fetchAlmanax asks doduapi for the range of Paris days', async () => {
    const { getJson, urls } = scripted(almanaxRaw);
    await fetchAlmanax('2026-12-12', '2026-12-19', 'fr', getJson);
    expect(urls).toEqual([
      'https://api.dofusdu.de/dofus3/v1/fr/almanax?range%5Bfrom%5D=2026-12-12&range%5Bto%5D=2026-12-19',
    ]);
  });

  it('retries once after a network error or a 5xx', async () => {
    const a = scripted(new TypeError('offline'), guideSample);
    expect((await fetchGuide(1001, a.getJson)).id).toBe(1001);
    expect(a.urls).toHaveLength(2);
    const b = scripted(new HttpError(503), guideSample);
    await fetchGuide(1001, b.getJson);
    expect(b.urls).toHaveLength(2);
  });

  it('gives up after two attempts', async () => {
    const { getJson, urls } = scripted(new HttpError(500));
    await expect(fetchGuide(1, getJson)).rejects.toBeInstanceOf(HttpError);
    expect(urls).toHaveLength(2);
  });

  it('does not retry a 4xx', async () => {
    const { getJson, urls } = scripted(new HttpError(404));
    await expect(fetchGuide(1, getJson)).rejects.toMatchObject({ status: 404 });
    expect(urls).toHaveLength(1);
  });
});

describe('rate limit (429)', () => {
  afterEach(() => vi.useRealTimers());

  it('waits Retry-After then retries, at most 3 attempts', async () => {
    vi.useFakeTimers();
    const limited = () => new HttpError(429, new Headers({ 'retry-after': '5' }));
    const { getJson, urls } = scripted(limited(), limited(), guideSample);
    const promise = fetchGuide(1001, getJson);
    await vi.advanceTimersByTimeAsync(4_000);
    expect(urls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(urls).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(5_000);
    expect((await promise).id).toBe(1001);
  });

  it('gives up after 3 rate-limited attempts', async () => {
    vi.useFakeTimers();
    const { getJson, urls } = scripted(...Array.from({ length: 3 }, () => new HttpError(429)));
    const promise = expect(fetchGuide(1, getJson)).rejects.toMatchObject({ status: 429 });
    await vi.advanceTimersByTimeAsync(180_000);
    await promise;
    expect(urls).toHaveLength(3);
  });
});
