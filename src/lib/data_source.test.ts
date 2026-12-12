import { describe, expect, it } from 'vitest';
import { purgeDofusdbCache } from './data_source';
import { createMemoryStore } from './platform/store';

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
