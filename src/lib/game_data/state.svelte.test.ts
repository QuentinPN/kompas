import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const syncDataset = vi.fn();
vi.mock('./sync', () => ({ syncDataset, readLocalManifest: async () => null }));
vi.mock('../platform/data_files', () => ({ openDataFiles: () => ({}) }));
vi.mock('../platform/http', () => ({ httpGetBytes: vi.fn() }));

const MINUTE = 60_000;
const ok = { manifest: { gameVersion: 'v' }, updated: false };

async function load() {
  vi.resetModules();
  return import('./state.svelte');
}

describe('game data sync retry', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    syncDataset.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it('retries a failed sync after 1, 5 then 30 minutes, then waits for the 24 h check', async () => {
    syncDataset.mockRejectedValue(new Error('offline'));
    const { startGameData } = await load();
    await startGameData();
    await vi.advanceTimersByTimeAsync(0);
    expect(syncDataset).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(syncDataset).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    expect(syncDataset).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(30 * MINUTE);
    expect(syncDataset).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(23 * 60 * MINUTE);
    expect(syncDataset).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(24 * MINUTE);
    expect(syncDataset).toHaveBeenCalledTimes(5);
  });

  it('stops retrying once a sync succeeds', async () => {
    syncDataset.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(ok);
    const { startGameData } = await load();
    await startGameData();
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(syncDataset).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(syncDataset).toHaveBeenCalledTimes(2);
  });

  it('never runs two syncs at once when a retry comes due during a manual refresh', async () => {
    syncDataset.mockRejectedValueOnce(new Error('offline'));
    const { startGameData, refreshGameData } = await load();
    await startGameData();
    await vi.advanceTimersByTimeAsync(0);
    let release: (value: unknown) => void = () => undefined;
    syncDataset.mockImplementation(() => new Promise((resolve) => (release = resolve)));
    void refreshGameData();
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(syncDataset).toHaveBeenCalledTimes(2);
    release(ok);
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(syncDataset).toHaveBeenCalledTimes(2);
  });
});
