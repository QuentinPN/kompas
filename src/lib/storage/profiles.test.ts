import { describe, expect, it } from 'vitest';
import { createMemoryStore } from '../platform/store';
import type { Profile } from '../types';
import {
  DEFAULT_PROFILE_ID,
  getProgress,
  loadProfiles,
  playerStats,
  saveProfiles,
  setChecked,
  setCurrentStep,
} from './profiles';

const empty = (): Profile => ({ id: 'p', name: 'P', progress: {} });
const NOW = new Date('2026-12-11T10:00:00Z');

describe('setCurrentStep', () => {
  it.each([
    [-3, 0],
    [0, 0],
    [4, 4],
    [5, 4],
    [99, 4],
  ])('clamps step %i to %i for 5 steps', (step, expected) => {
    expect(getProgress(setCurrentStep(empty(), 7, step, 5, NOW), 7)?.currentStep).toBe(expected);
  });

  it('clamps to 0 for a guide with no steps and for a non-finite step', () => {
    expect(getProgress(setCurrentStep(empty(), 7, 3, 0, NOW), 7)?.currentStep).toBe(0);
    expect(getProgress(setCurrentStep(empty(), 7, Number.NaN, 5, NOW), 7)?.currentStep).toBe(0);
  });

  it('does not mutate its input, stamps updatedAt and keeps other guides and checked boxes', () => {
    const before = setChecked(setCurrentStep(empty(), 1, 2, 5, NOW), 1, 2, 0, true, NOW);
    const frozen = structuredClone(before);
    const later = new Date('2026-12-12T08:00:00Z');
    const after = setCurrentStep(before, 1, 3, 5, later);
    expect(before).toEqual(frozen);
    expect(after.progress[1]).toEqual({
      currentStep: 3,
      checked: { 2: [0] },
      updatedAt: later.toISOString(),
    });
  });
});

describe('setChecked', () => {
  it('is idempotent: setting the same value twice equals setting it once', () => {
    const once = setChecked(empty(), 1, 0, 2, true, NOW);
    expect(setChecked(once, 1, 0, 2, true, NOW)).toEqual(once);
    const off = setChecked(once, 1, 0, 2, false, NOW);
    expect(setChecked(off, 1, 0, 2, false, NOW)).toEqual(off);
    expect(getProgress(off, 1)?.checked[0] ?? []).toEqual([]);
  });

  it('keeps indexes sorted and unique across several boxes', () => {
    let p = empty();
    for (const i of [3, 1, 3, 2]) p = setChecked(p, 1, 0, i, true, NOW);
    p = setChecked(p, 1, 0, 2, false, NOW);
    expect(getProgress(p, 1)?.checked[0]).toEqual([1, 3]);
  });

  it('does not change the current step of an existing guide', () => {
    const p = setChecked(setCurrentStep(empty(), 1, 4, 5, NOW), 1, 0, 0, true, NOW);
    expect(getProgress(p, 1)?.currentStep).toBe(4);
  });
});

describe('profiles persistence', () => {
  it('creates a default profile when nothing is stored', async () => {
    const profiles = await loadProfiles(createMemoryStore());
    expect(profiles).toHaveLength(1);
    expect(profiles[0]?.id).toBe(DEFAULT_PROFILE_ID);
  });

  it('round-trips progress through the store', async () => {
    const store = createMemoryStore();
    const p = setCurrentStep(empty(), 9, 2, 5, NOW);
    await saveProfiles(store, [p]);
    expect(await loadProfiles(store)).toEqual([p]);
  });

  it('falls back to the default profile when the stored value is malformed', async () => {
    const store = createMemoryStore();
    await store.set('profiles', [{ nope: true }, 'x']);
    expect((await loadProfiles(store)).map((p) => p.id)).toEqual([DEFAULT_PROFILE_ID]);
  });
});

describe('playerStats', () => {
  it('reads 0 for stats missing from an older profile or stored with an invalid value', () => {
    expect(playerStats(empty())).toEqual({ fuite: 0, retraitPA: 0, retraitPM: 0 });
    const corrupt = { ...empty(), stats: { fuite: 'x', retraitPA: 32 } } as unknown as Profile;
    expect(playerStats(corrupt)).toEqual({ fuite: 0, retraitPA: 32, retraitPM: 0 });
  });
});
