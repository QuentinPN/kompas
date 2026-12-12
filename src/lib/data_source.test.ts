import { describe, expect, it, vi } from 'vitest';
import { fetchAlmanax } from './api';
import { DataSourceDisabledError, purgeDofusdbCache } from './data_source';
import { dofusdbGet, dofusdbGetAll, dofusdbGetByIds } from './dofusdb';
import { createMemoryStore } from './platform/store';

// Licence de l'API DofusDB : tant que la source est coupée, aucune requête ne doit partir.
describe('disabled DofusDB source', () => {
  it.each([
    ['dofusdbGet', (g: () => Promise<unknown>) => dofusdbGet('monsters', {}, g)],
    ['dofusdbGetAll', (g: () => Promise<unknown>) => dofusdbGetAll('monsters', {}, () => null, g)],
    [
      'dofusdbGetByIds',
      (g: () => Promise<unknown>) => dofusdbGetByIds('monsters', [1], {}, () => null, g),
    ],
    ['fetchAlmanax', (g: () => Promise<unknown>) => fetchAlmanax(new Date(), 'fr', g)],
  ])('%s refuses to request', async (_name, call) => {
    const getJson = vi.fn(async () => ({}));
    await expect(call(getJson)).rejects.toBeInstanceOf(DataSourceDisabledError);
    expect(getJson).not.toHaveBeenCalled();
  });
});

describe('purgeDofusdbCache', () => {
  it('removes every cached entry and can run again on an empty store', async () => {
    const memory = createMemoryStore();
    await memory.set('breeds', { savedAt: 1, data: [] });
    await memory.set('bosses', { savedAt: 1, data: [] });
    const store = Promise.resolve(memory);
    await purgeDofusdbCache(store);
    expect(await memory.keys()).toEqual([]);
    await expect(purgeDofusdbCache(store)).resolves.toBeUndefined();
  });
});
