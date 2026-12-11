import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStore } from './store';

const load = vi.hoisted(() => vi.fn());
vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => true }));
vi.mock('@tauri-apps/plugin-store', () => ({ Store: { load } }));

describe('memory store', () => {
  it('does not alias stored values (mirrors persistence to disk)', async () => {
    const store = createMemoryStore();
    const value = { list: [1] };
    await store.set('k', value);
    value.list.push(2);
    const read = await store.get<{ list: number[] }>('k');
    expect(read).toEqual({ list: [1] });
    read?.list.push(3);
    expect(await store.get('k')).toEqual({ list: [1] });
  });
});

describe('openStore', () => {
  beforeEach(() => load.mockReset());

  it('retries after a failed load instead of caching the rejection', async () => {
    const { openStore } = await import('./store');
    load.mockRejectedValueOnce(new Error('disk')).mockResolvedValueOnce({});
    await expect(openStore('retry.json')).rejects.toThrow('disk');
    await expect(openStore('retry.json')).resolves.toBeDefined();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
