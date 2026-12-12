import { describe, expect, it } from 'vitest';
import { createMemoryStore } from './platform/store';
import { DEFAULT_SETTINGS, MIN_OPACITY } from './storage/settings';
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

describe('applyIntent : bornes', () => {
  it('moves back from the last step when the saved step is beyond the guide', () => {
    const state = initial();
    const saved = applyIntent(
      state,
      { type: 'step/set', guideId: 7, step: 10, stepCount: 11 },
      NOW,
    );
    expect(stepOf(saved, 7)).toBe(10);
    const next = applyIntent(
      saved,
      { type: 'step/move', guideId: 7, delta: -1, stepCount: 5 },
      NOW,
    );
    expect(stepOf(next, 7)).toBe(3);
  });

  it('keeps the opacity at or above the minimum when patching settings', () => {
    const next = applyIntent(initial(), { type: 'settings/patch', patch: { opacity: 0 } }, NOW);
    expect(next.settings.opacity).toBe(MIN_OPACITY);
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

  it('records boss stats on the active profile only, keeping the fields not patched', () => {
    let s = applyIntent(
      initial(),
      { type: 'profile/stats', stats: { fuite: 40, retraitPA: 32 } },
      NOW,
    );
    s = applyIntent(s, { type: 'profile/stats', stats: { retraitPA: -5, retraitPM: 20.7 } }, NOW);
    expect(s.profiles.find((p) => p.id === 'default')?.stats).toEqual({
      fuite: 40,
      retraitPA: 0,
      retraitPM: 20,
    });
    expect(s.profiles.find((p) => p.id === 'alt')?.stats).toBeUndefined();
  });

  it('ticks several world tour rows in one intent on the active profile, null clearing them', () => {
    const set = (keys: string[], value: true | null): Intent => ({
      type: 'checklist/set',
      listId: 'metag',
      keys,
      value,
    });
    const checklists = (s: AppState, id: string) => s.profiles.find((p) => p.id === id)?.checklists;
    let s = applyIntent(initial(), set(['1', '8', '9'], true), NOW);
    expect(checklists(s, 'default')).toEqual({ metag: { 1: true, 8: true, 9: true } });
    s = applyIntent(s, set(['8'], null), NOW);
    expect(checklists(s, 'default')).toEqual({ metag: { 1: true, 9: true } });
    expect(checklists(s, 'alt')).toBeUndefined();
    // Intention malformée (ancienne forme, valeur inattendue) : l'état ne bouge pas.
    const malformed = { type: 'checklist/set', listId: 'metag', key: '2', value: false };
    expect(applyIntent(s, malformed as unknown as Intent, NOW)).toBe(s);
  });

  it('never deletes the last profile', () => {
    const state = initial({ profiles: [{ id: 'default', name: 'P', progress: {} }] });
    expect(applyIntent(state, { type: 'profile/delete', id: 'default' }, NOW)).toBe(state);
  });
});

describe('applyIntent : guides du profil', () => {
  const open = (guideId: number): Intent => ({ type: 'tab/open', guideId, tabId: 'n1' });
  const progressOf = (s: AppState, guideId: number, profileId = s.settings.activeProfileId) =>
    s.profiles.find((p) => p.id === profileId)?.progress[guideId];

  it('attaches an opened guide to the active profile only, at step 0', () => {
    let s = applyIntent(initial(), { type: 'profile/switch', id: 'alt' }, NOW);
    s = applyIntent(s, open(42), NOW);
    expect(progressOf(s, 42, 'alt')).toEqual({
      currentStep: 0,
      checked: {},
      updatedAt: NOW.toISOString(),
    });
    expect(progressOf(s, 42, 'default')).toBeUndefined();
  });

  it('keeps existing progress when the guide is opened again', () => {
    let s = applyIntent(initial(), { type: 'step/set', guideId: 42, step: 3, stepCount: 10 }, NOW);
    s = applyIntent(s, open(42), new Date('2026-12-12T10:00:00Z'));
    expect(progressOf(s, 42)?.currentStep).toBe(3);
    expect(progressOf(s, 42)?.updatedAt).toBe(NOW.toISOString());
  });

  it('attaches a guide whose tab is already open when this profile has no progress for it', () => {
    const s = applyIntent(initial(), open(7), NOW);
    expect(progressOf(s, 7)?.currentStep).toBe(0);
  });

  it('forgets a guide for the active profile only, keeping the others', () => {
    let s = applyIntent(initial(), open(42), NOW);
    s = applyIntent(s, { type: 'profile/switch', id: 'alt' }, NOW);
    s = applyIntent(s, open(42), NOW);
    s = applyIntent(s, open(43), NOW);
    s = applyIntent(s, { type: 'guide/forget', guideId: 42 }, NOW);
    expect(progressOf(s, 42, 'alt')).toBeUndefined();
    expect(progressOf(s, 43, 'alt')).toBeDefined();
    expect(progressOf(s, 42, 'default')).toBeDefined();
  });

  it('closes every tab of a forgotten guide, so a later step does not recreate its progress', () => {
    const tabs: TabsState = {
      ...TABS,
      tabs: [...TABS.tabs, { id: 'b', guideId: 8 }],
      controlled: { windowLabel: 'guide-d', tabId: 'd' },
    };
    let s = initial({ tabs });
    s = applyIntent(s, { type: 'guide/forget', guideId: 8 }, NOW);
    expect(s.tabs.tabs.map((t) => t.id)).toEqual(['a']);
    expect(s.tabs.detached).toEqual([]);
    expect(s.tabs.controlled).not.toMatchObject({ tabId: 'd' });
    const global: Intent = {
      type: 'step/global',
      tab: { windowLabel: 'guide-d', tabId: 'd' },
      guideId: 8,
      delta: 1,
      stepCount: 10,
    };
    s = applyIntent(s, global, NOW);
    expect(s.profiles[0]?.progress[8]).toBeUndefined();
  });

  it('remaps the progress of every profile on an updated guide, and only that guide', () => {
    const at = (currentStep: number) => ({ currentStep, checked: {}, updatedAt: '' });
    const s = initial({
      profiles: [
        { id: 'default', name: 'P', progress: { 42: at(1), 43: at(1) } },
        { id: 'alt', name: 'Alt', progress: { 42: at(0) } },
        { id: 'other', name: 'O', progress: {} },
      ],
    });
    const ids = (...list: number[]) => list.map((id) => ({ id }));
    const next = applyIntent(
      s,
      { type: 'guide/remap', guideId: 42, oldSteps: ids(10, 20), newSteps: ids(5, 10, 20) },
      NOW,
    );
    expect(progressOf(next, 42, 'default')?.currentStep).toBe(2);
    expect(progressOf(next, 42, 'alt')?.currentStep).toBe(1);
    expect(progressOf(next, 43, 'default')?.currentStep).toBe(1);
    expect(next.profiles[2]?.progress).toEqual({});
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

  it('persists an import and shows it to detached windows', async () => {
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
    createDetachedSync({ transport: bus, onChange: (m) => (seenByDetached = m.state) });

    main.dispatch({
      type: 'profile/import',
      profiles: [
        { name: 'alt', progress: { 8: { currentStep: 5, checked: {}, updatedAt: null } } },
        { name: 'Cra', progress: {} },
      ],
    });
    await settle();
    await main.flush();

    const saved = await loadProfiles(store);
    expect(saved.find((p) => p.id === 'alt')?.progress[8]?.currentStep).toBe(5);
    expect(saved.map((p) => p.name)).toEqual(['Principal', 'Alt', 'Cra']);
    expect(seenByDetached).toEqual(main.state());
  });
});

describe('rev des diffusions', () => {
  it('stamps each broadcast with a larger rev', () => {
    const revs: number[] = [];
    const main = createMainSync({
      initial: initial(),
      transport: { ...createBus(), broadcast: (m) => revs.push(m.rev) },
      persist: {},
      onChange: () => {},
      now: () => NOW,
    });
    main.dispatch({ type: 'step/set', guideId: 7, step: 1, stepCount: 10 });
    main.dispatch({ type: 'step/set', guideId: 7, step: 2, stepCount: 10 });
    main.dispatch({ type: 'sync/hello' });
    const base = NOW.getTime();
    expect(revs).toEqual([base + 1, base + 2, base + 3]);
  });

  it('a reloaded main window outranks the revs sent before the reload', () => {
    const revs: number[] = [];
    const make = (at: Date) =>
      createMainSync({
        initial: initial(),
        transport: { ...createBus(), broadcast: (m) => revs.push(m.rev) },
        persist: {},
        onChange: () => {},
        now: () => at,
      });
    make(NOW).dispatch({ type: 'sync/hello' });
    make(new Date(NOW.getTime() + 1000)).dispatch({ type: 'sync/hello' });
    expect(revs[1]).toBeGreaterThan(revs[0]!);
  });

  it('ignores a message that is not newer than the last applied one', () => {
    let deliver: (m: StateMessage) => void = () => {};
    const applied: number[] = [];
    createDetachedSync({
      transport: {
        ...createBus(),
        onState: (cb) => ((deliver = cb), () => {}),
        sendIntent: () => {},
      },
      onChange: (m) => applied.push(m.rev),
    });
    const msg = (rev: number): StateMessage => ({ state: initial(), rev });
    for (const rev of [2, 1, 2, 3]) deliver(msg(rev));
    expect(applied).toEqual([2, 3]);
  });
});
