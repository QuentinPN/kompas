import { describe, expect, it } from 'vitest';
import { createMemoryStore } from './platform/store';
import { DEFAULT_SETTINGS } from './storage/settings';
import { loadProfiles, saveProfiles } from './storage/profiles';
import {
  applyIntent,
  createDetachedSync,
  createMainSync,
  type AppState,
  type Intent,
  type StateMessage,
  type SyncTransport,
} from './sync';
import type { TabsState } from './tabs';

const NOW = new Date('2026-12-11T10:00:00Z');

/** Guide 7 ouvert dans la fenêtre principale (onglet `a`) et guide 8 détaché (onglet `d`). */
const TABS: TabsState = {
  tabs: [{ id: 'a', guideId: 7 }],
  activeId: 'a',
  detached: [{ id: 'd', guideId: 8 }],
  controlled: { windowLabel: 'guide-d', tabId: 'd' },
};

function initial(overrides: Partial<AppState> = {}): AppState {
  return {
    settings: DEFAULT_SETTINGS,
    profiles: [
      { id: 'default', name: 'Principal', progress: {} },
      { id: 'alt', name: 'Alt', progress: {} },
    ],
    tabs: TABS,
    ...overrides,
  };
}

const stepOf = (s: AppState, guideId: number, profileId = s.settings.activeProfileId) =>
  s.profiles.find((p) => p.id === profileId)?.progress[guideId]?.currentStep;

describe('applyIntent : entrées globales', () => {
  const global = (tab: { windowLabel: string; tabId: string }): Intent => ({
    type: 'step/global',
    tab,
    guideId: 8,
    delta: 1,
    stepCount: 10,
  });

  it('moves the controlled guide one step', () => {
    const next = applyIntent(initial(), global({ windowLabel: 'guide-d', tabId: 'd' }), NOW);
    expect(stepOf(next, 8)).toBe(1);
  });

  const mainA = { windowLabel: 'main', tabId: 'a' };
  it.each<[string, TabsState]>([
    ['another tab is controlled', { ...TABS, controlled: mainA }],
    ['no guide is controlled', { ...TABS, controlled: null }],
    ['the controlled guide was just closed', { ...TABS, detached: [], controlled: mainA }],
  ])('does nothing when %s', (_name, tabs) => {
    const state = initial({ tabs });
    const next = applyIntent(state, global({ windowLabel: 'guide-d', tabId: 'd' }), NOW);
    expect(next).toBe(state);
  });
});

describe('applyIntent : profils', () => {
  it('records progress in the profile active when the intent is applied', () => {
    let s = applyIntent(initial(), { type: 'profile/switch', id: 'alt' }, NOW);
    s = applyIntent(s, { type: 'step/set', guideId: 7, step: 4, stepCount: 10 }, NOW);
    expect(stepOf(s, 7, 'alt')).toBe(4);
    expect(stepOf(s, 7, 'default')).toBeUndefined();
  });

  it('switches to a remaining profile when the active one is deleted', () => {
    const s = applyIntent(initial(), { type: 'profile/delete', id: 'default' }, NOW);
    expect(s.profiles.map((p) => p.id)).toEqual(['alt']);
    expect(s.settings.activeProfileId).toBe('alt');
  });

  it('never deletes the last profile', () => {
    const state = initial({ profiles: [{ id: 'default', name: 'P', progress: {} }] });
    expect(applyIntent(state, { type: 'profile/delete', id: 'default' }, NOW)).toBe(state);
  });
});

/** Bus d'événements entre fenêtres, livré de façon asynchrone comme les événements Tauri. */
function createBus() {
  const intentListeners = new Set<(i: Intent) => void>();
  const stateListeners = new Set<(m: StateMessage) => void>();
  const later = (fn: () => void) => void Promise.resolve().then(fn);
  const transport: SyncTransport = {
    sendIntent: (i) => later(() => intentListeners.forEach((cb) => cb(structuredClone(i)))),
    onIntent: (cb) => (intentListeners.add(cb), () => intentListeners.delete(cb)),
    broadcast: (m) => later(() => stateListeners.forEach((cb) => cb(structuredClone(m)))),
    onState: (cb) => (stateListeners.add(cb), () => stateListeners.delete(cb)),
  };
  return transport;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('createMainSync : un seul écrivain', () => {
  it('keeps every change when two windows edit the same guide at the same time', async () => {
    const bus = createBus();
    const store = createMemoryStore();
    const main = createMainSync({
      initial: initial(),
      transport: bus,
      persist: { profiles: (p) => saveProfiles(store, p) },
      onChange: () => {},
      now: () => NOW,
    });
    let seenByDetached: AppState | null = null;
    const detached = createDetachedSync({
      transport: bus,
      onChange: (m) => (seenByDetached = m.state),
    });

    // Les deux fenêtres agissent sur le guide 8 sans attendre la diffusion de l'autre.
    detached.dispatch({ type: 'check/set', guideId: 8, stepIndex: 0, index: 0, value: true });
    main.dispatch({ type: 'check/set', guideId: 8, stepIndex: 0, index: 2, value: true });
    detached.dispatch({ type: 'step/move', guideId: 8, delta: 1, stepCount: 10 });
    main.dispatch({ type: 'step/move', guideId: 8, delta: 1, stepCount: 10 });
    await settle();
    await main.flush();

    const saved = (await loadProfiles(store)).find((p) => p.id === 'default')?.progress[8];
    expect(saved?.checked[0]).toEqual([0, 2]);
    expect(saved?.currentStep).toBe(2);
    expect(seenByDetached).toEqual(main.state());
  });
});
