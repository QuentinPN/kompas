import { describe, expect, it } from 'vitest';
import { createMemoryStore } from '../platform/store';
import type { Guide } from '../types';
import { cacheGuide, deleteCachedGuide, getCachedGuide, listCachedGuides } from './guide_cache';

const guide = (id: number): Guide => ({
  id,
  name: `Guide ${id}`,
  status: 'gp',
  lang: 'fr',
  gameType: 'dofus',
  descriptionHtml: '',
  nodeImage: null,
  likes: 0,
  dislikes: 0,
  updatedAt: '2026-11-17T10:55:54.000000Z',
  author: null,
  steps: [{ id: 1, name: null, map: null, x: null, y: null, html: '<p>a</p>' }],
});

describe('guide cache', () => {
  it('returns null for an unknown guide', async () => {
    expect(await getCachedGuide(createMemoryStore(), 1)).toBeNull();
  });

  it('stores, replaces, lists and deletes guides by id without mixing them with other keys', async () => {
    const store = createMemoryStore();
    await store.set('unrelated', { id: 5 });
    await cacheGuide(store, guide(1));
    await cacheGuide(store, guide(2));
    await cacheGuide(store, { ...guide(1), name: 'Renamed' });

    expect((await getCachedGuide(store, 1))?.name).toBe('Renamed');
    expect((await listCachedGuides(store)).map((g) => g.id).sort()).toEqual([1, 2]);

    await deleteCachedGuide(store, 1);
    expect(await getCachedGuide(store, 1)).toBeNull();
    expect((await listCachedGuides(store)).map((g) => g.id)).toEqual([2]);
  });
});

describe('guide cache corruption', () => {
  it('ignores corrupt entries when reading and listing', async () => {
    const store = createMemoryStore();
    await cacheGuide(store, guide(1));
    await store.set('guide:2', { id: 2, name: 'x', steps: 'nope' });
    await store.set('guide:3', 'garbage');
    expect(await getCachedGuide(store, 2)).toBeNull();
    expect(await getCachedGuide(store, 3)).toBeNull();
    expect((await listCachedGuides(store)).map((g) => g.id)).toEqual([1]);
  });
});
