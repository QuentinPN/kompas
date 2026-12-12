import { sameTab } from './controlled';
import { mergeProfiles, type ImportedProfile } from './ganymede_import';
import { remapProgress } from './guide_update';
import {
  cleanProfileName,
  getProgress,
  removeGuide,
  setChecked,
  setChecklistOverride,
  setCurrentStep,
  setPlayerStats,
  startGuide,
} from './storage/profiles';
import { migrate } from './storage/settings';
import {
  activateTab,
  attachTab,
  closeOtherTabs,
  closeTab,
  controlTab,
  detachTab,
  duplicateTab,
  findTab,
  moveTab,
  openTab,
  setTabTarget,
  type LinkTarget,
  type TabsState,
} from './tabs';
import type { GuideStep, PlayerStats, Profile, Settings, TabRef } from './types';

// État partagé entre fenêtres (design §8). Un seul écrivain : la fenêtre principale applique
// chaque intention dans l'ordre d'arrivée, persiste, puis diffuse l'état complet ; les fenêtres
// détachées n'écrivent jamais, elles envoient des intentions. Les intentions décrivent une
// opération (« étape +1 », « cocher la case 2 ») et jamais l'état vu par l'émetteur : deux fenêtres
// qui agissent en même temps sur le même guide ne s'écrasent pas.

export type AppState = { settings: Settings; profiles: Profile[]; tabs: TabsState };

export type SettingsPatch = Partial<Omit<Settings, 'schemaVersion' | 'activeProfileId'>>;

export type Intent =
  /** Étape absolue (barre de progression, lien), bornée à `[0, stepCount - 1]`. */
  | { type: 'step/set'; guideId: number; step: number; stepCount: number }
  /** Étape relative (Préc. / Suiv., ← / →). */
  | { type: 'step/move'; guideId: number; delta: number; stepCount: number }
  /** Bouton latéral ou raccourci global : ignoré si `tab` n'est plus le guide contrôlé. */
  | { type: 'step/global'; tab: TabRef; guideId: number; delta: number; stepCount: number }
  | { type: 'check/set'; guideId: number; stepIndex: number; index: number; value: boolean }
  /**
   * `tabId` est tiré par l'émetteur ; ignoré si le guide est déjà ouvert. Ouvrir un guide le
   * rattache au profil actif (progression à l'étape 0 si absente).
   */
  | { type: 'tab/open'; guideId: number; tabId: string; target?: LinkTarget }
  /** Retire un guide du profil actif (sa progression) ; le guide reste téléchargé. */
  | { type: 'guide/forget'; guideId: number }
  /** Guide mis à jour : la progression de chaque profil suit ses étapes (voir `remapProgress`). */
  | {
      type: 'guide/remap';
      guideId: number;
      oldSteps: Pick<GuideStep, 'id'>[];
      newSteps: Pick<GuideStep, 'id'>[];
    }
  | { type: 'tab/activate'; tabId: string }
  | { type: 'tab/close'; tabId: string }
  | { type: 'tab/closeOthers'; tabId: string }
  | { type: 'tab/move'; from: number; to: number }
  | { type: 'tab/duplicate'; tabId: string; newId: string }
  | { type: 'tab/detach'; tabId: string }
  | { type: 'tab/attach'; tabId: string }
  | { type: 'tab/clearTarget'; tabId: string }
  | { type: 'controlled/interact'; tab: TabRef }
  | { type: 'controlled/focusWindow'; tab: TabRef | null }
  | { type: 'settings/patch'; patch: SettingsPatch }
  | { type: 'profile/add'; id: string; name: string }
  | { type: 'profile/rename'; id: string; name: string }
  | { type: 'profile/delete'; id: string }
  | { type: 'profile/switch'; id: string }
  /** Stats du profil actif pour l'outil Boss (voir `setPlayerStats`). */
  | { type: 'profile/stats'; stats: Partial<PlayerStats> }
  /** Tour du Monde : lignes cochées à la main (`true`) ou décochées (`null`), en une seule fois. */
  | { type: 'checklist/set'; listId: string; keys: string[]; value: true | null }
  /** Profils lus dans Ganymède, fusionnés par nom (voir `mergeProfiles`). */
  | { type: 'profile/import'; profiles: ImportedProfile[] }
  /** Une fenêtre détachée qui démarre demande l'état courant. */
  | { type: 'sync/hello' };

/** Étape changée par une entrée globale : la fenêtre du guide affiche « Étape N / M ». */
export type StepToast = { windowLabel: string; tabId: string; step: number; stepCount: number };

/**
 * `rev` croît à chaque diffusion : les événements peuvent arriver dans le désordre, un récepteur
 * ignore tout message de `rev` inférieur ou égal au dernier appliqué. `guidesVersion` change
 * quand le cache des guides change : les fenêtres détachées relisent alors le store.
 */
export type StateMessage = {
  state: AppState;
  toast?: StepToast;
  rev: number;
  guidesVersion?: number;
};

function activeProfile(state: AppState): Profile | undefined {
  return state.profiles.find((p) => p.id === state.settings.activeProfileId) ?? state.profiles[0];
}

function updateActiveProfile(state: AppState, update: (p: Profile) => Profile): AppState {
  const current = activeProfile(state);
  if (!current) return state;
  const updated = update(current);
  if (updated === current) return state;
  return { ...state, profiles: state.profiles.map((p) => (p === current ? updated : p)) };
}

function moveStep(
  state: AppState,
  guideId: number,
  delta: number,
  stepCount: number,
  now: Date,
): AppState {
  if (stepCount <= 0) return state;
  return updateActiveProfile(state, (p) => {
    // Une étape enregistrée au-delà du guide (guide mis à jour, raccourci) est ramenée dans ses bornes.
    const from = Math.min(getProgress(p, guideId)?.currentStep ?? 0, stepCount - 1);
    return setCurrentStep(p, guideId, from + delta, stepCount, now);
  });
}

function withTabs(state: AppState, tabs: TabsState): AppState {
  return tabs === state.tabs ? state : { ...state, tabs };
}

/**
 * Applique une intention. Pure : renvoie `state` lui-même quand rien ne change, et réutilise les
 * tranches (`settings`, `profiles`, `tabs`) inchangées pour que l'appelant ne persiste que le reste.
 */
export function applyIntent(state: AppState, intent: Intent, now: Date = new Date()): AppState {
  switch (intent.type) {
    case 'step/set':
      if (intent.stepCount <= 0) return state;
      return updateActiveProfile(state, (p) =>
        setCurrentStep(p, intent.guideId, intent.step, intent.stepCount, now),
      );
    case 'step/move':
      return moveStep(state, intent.guideId, intent.delta, intent.stepCount, now);
    case 'step/global': {
      const tab = findTab(state.tabs, intent.tab.tabId);
      if (!sameTab(state.tabs.controlled, intent.tab) || tab?.guideId !== intent.guideId) {
        return state;
      }
      return moveStep(state, intent.guideId, intent.delta, intent.stepCount, now);
    }
    case 'check/set':
      return updateActiveProfile(state, (p) =>
        setChecked(p, intent.guideId, intent.stepIndex, intent.index, intent.value, now),
      );
    case 'tab/open': {
      const opened = withTabs(
        state,
        openTab(state.tabs, intent.guideId, intent.tabId, intent.target).state,
      );
      return updateActiveProfile(opened, (p) => startGuide(p, intent.guideId, now));
    }
    case 'guide/forget': {
      const ids = [...state.tabs.tabs, ...state.tabs.detached]
        .filter((t) => t.guideId === intent.guideId)
        .map((t) => t.id);
      const closed = withTabs(
        state,
        ids.reduce((tabs, id) => closeTab(tabs, id), state.tabs),
      );
      return updateActiveProfile(closed, (p) => removeGuide(p, intent.guideId));
    }
    case 'guide/remap': {
      const { guideId, oldSteps, newSteps } = intent;
      if (!state.profiles.some((p) => getProgress(p, guideId))) return state;
      const profiles = state.profiles.map((p) => {
        const progress = getProgress(p, guideId);
        if (!progress) return p;
        const remapped = remapProgress(progress, oldSteps, newSteps);
        return { ...p, progress: { ...p.progress, [guideId]: remapped } };
      });
      return { ...state, profiles };
    }
    case 'tab/activate':
      return withTabs(state, activateTab(state.tabs, intent.tabId));
    case 'tab/close':
      return withTabs(state, closeTab(state.tabs, intent.tabId));
    case 'tab/closeOthers':
      return withTabs(state, closeOtherTabs(state.tabs, intent.tabId));
    case 'tab/move':
      return withTabs(state, moveTab(state.tabs, intent.from, intent.to));
    case 'tab/duplicate':
      return withTabs(state, duplicateTab(state.tabs, intent.tabId, intent.newId));
    case 'tab/detach':
      return withTabs(state, detachTab(state.tabs, intent.tabId));
    case 'tab/attach':
      return withTabs(state, attachTab(state.tabs, intent.tabId));
    case 'tab/clearTarget':
      return withTabs(state, setTabTarget(state.tabs, intent.tabId, null));
    case 'controlled/interact':
      return withTabs(state, controlTab(state.tabs, { type: 'interact', tab: intent.tab }));
    case 'controlled/focusWindow':
      return withTabs(state, controlTab(state.tabs, { type: 'focusWindow', tab: intent.tab }));
    case 'settings/patch': {
      const { activeProfileId } = state.settings;
      const settings = migrate({ ...state.settings, ...intent.patch, activeProfileId });
      return JSON.stringify(settings) === JSON.stringify(state.settings)
        ? state
        : { ...state, settings };
    }
    case 'profile/add': {
      const name = cleanProfileName(intent.name);
      if (!name || state.profiles.some((p) => p.id === intent.id)) return state;
      return { ...state, profiles: [...state.profiles, { id: intent.id, name, progress: {} }] };
    }
    case 'profile/rename': {
      const name = cleanProfileName(intent.name);
      if (!name || !state.profiles.some((p) => p.id === intent.id)) return state;
      return {
        ...state,
        profiles: state.profiles.map((p) => (p.id === intent.id ? { ...p, name } : p)),
      };
    }
    case 'profile/delete': {
      const profiles = state.profiles.filter((p) => p.id !== intent.id);
      if (profiles.length === state.profiles.length || profiles.length === 0) return state;
      const first = profiles[0] as Profile;
      const activeProfileId =
        state.settings.activeProfileId === intent.id ? first.id : state.settings.activeProfileId;
      return { ...state, profiles, settings: { ...state.settings, activeProfileId } };
    }
    case 'profile/switch':
      if (!state.profiles.some((p) => p.id === intent.id)) return state;
      if (state.settings.activeProfileId === intent.id) return state;
      return { ...state, settings: { ...state.settings, activeProfileId: intent.id } };
    case 'profile/stats':
      return updateActiveProfile(state, (p) => setPlayerStats(p, intent.stats));
    case 'checklist/set':
      return updateActiveProfile(state, (p) =>
        setChecklistOverride(p, intent.listId, intent.keys, intent.value),
      );
    case 'profile/import': {
      const { profiles } = mergeProfiles(state.profiles, intent.profiles, now);
      return profiles === state.profiles ? state : { ...state, profiles };
    }
    case 'sync/hello':
      return state;
  }
}

/** Étape affichée après une entrée globale appliquée, pour le toast de la fenêtre concernée. */
function toastFor(prev: AppState, next: AppState, intent: Intent): StepToast | undefined {
  if (intent.type !== 'step/global' || next === prev) return undefined;
  const step = activeProfile(next)?.progress[intent.guideId]?.currentStep ?? 0;
  return { ...intent.tab, step: step + 1, stepCount: intent.stepCount };
}

export type Unlisten = () => void;

/** Transport entre fenêtres : événements Tauri en production, bus en mémoire dans les tests. */
export type SyncTransport = {
  /** Fenêtre détachée → fenêtre principale. */
  sendIntent(intent: Intent): void;
  onIntent(cb: (intent: Intent) => void): Unlisten;
  /** Fenêtre principale → toutes les fenêtres. */
  broadcast(msg: StateMessage): void;
  onState(cb: (msg: StateMessage) => void): Unlisten;
};

/** Écritures disque, une par tranche ; une tranche sans écrivain n'est pas persistée. */
export type Persist = {
  [K in keyof AppState]?: (value: AppState[K]) => Promise<void>;
};

/** Intention à l'origine d'un changement ; `remote` : envoyée par une fenêtre détachée. */
export type ChangeCause = { intent: Intent; remote: boolean };

export type MainSync = {
  dispatch(intent: Intent): void;
  state(): AppState;
  /** Attend la fin des écritures en cours (avant de quitter l'application). */
  flush(): Promise<void>;
  stop(): void;
};

/**
 * Fenêtre principale : applique les intentions (les siennes et celles reçues), persiste les
 * tranches modifiées une écriture à la fois, et diffuse l'état. `onChange` reçoit chaque
 * nouvel état avec le précédent (effets locaux : fenêtres détachées, réglages système…).
 */
export function createMainSync(opts: {
  initial: AppState;
  transport: SyncTransport;
  persist: Persist;
  onChange: (msg: StateMessage, prev: AppState, cause: ChangeCause) => void;
  now?: () => Date;
  /** Version du cache des guides, jointe à chaque diffusion. */
  guidesVersion?: () => number;
}): MainSync {
  let state = opts.initial;
  // Seeded from the clock so a reloaded main window keeps outranking what detached windows saw.
  let rev = (opts.now?.() ?? new Date()).getTime();
  const stamp = (msg: Pick<StateMessage, 'state' | 'toast'>): StateMessage => ({
    ...msg,
    rev: ++rev,
    guidesVersion: opts.guidesVersion?.(),
  });
  const dirty = new Set<keyof AppState>();
  let writing: Promise<void> = Promise.resolve();
  let scheduled = false;

  async function writeDirty(): Promise<void> {
    scheduled = false;
    const keys = [...dirty];
    dirty.clear();
    for (const key of keys) {
      const write = opts.persist[key] as ((v: AppState[typeof key]) => Promise<void>) | undefined;
      await write?.(state[key]).catch((error: unknown) => {
        console.error(`Écriture de « ${key} » impossible`, error);
      });
    }
  }

  function schedulePersist() {
    if (scheduled) return;
    scheduled = true;
    // Les écritures sont enchaînées : chacune enregistre la dernière valeur de chaque tranche.
    writing = writing.then(writeDirty);
  }

  function apply(intent: Intent, remote: boolean) {
    const prev = state;
    const next = applyIntent(prev, intent, opts.now?.() ?? new Date());
    if (next === prev) {
      if (intent.type === 'sync/hello') opts.transport.broadcast(stamp({ state }));
      return;
    }
    state = next;
    for (const key of ['settings', 'profiles', 'tabs'] as const) {
      if (next[key] !== prev[key]) dirty.add(key);
    }
    schedulePersist();
    const msg = stamp({ state, toast: toastFor(prev, next, intent) });
    opts.transport.broadcast(msg);
    opts.onChange(msg, prev, { intent, remote });
  }

  const unlisten = opts.transport.onIntent((intent) => apply(intent, true));
  return {
    dispatch: (intent) => apply(intent, false),
    state: () => state,
    async flush() {
      // Une écriture peut en programmer une autre pendant qu'on attend.
      while (scheduled || dirty.size > 0) await writing;
      await writing;
    },
    stop: unlisten,
  };
}

export type DetachedSync = { dispatch(intent: Intent): void; stop(): void };

/** Fenêtre détachée : envoie ses intentions et reçoit l'état diffusé par la fenêtre principale. */
export function createDetachedSync(opts: {
  transport: SyncTransport;
  onChange: (msg: StateMessage) => void;
  /** Délai entre deux demandes d'état tant qu'aucun n'est reçu. */
  helloRetryMs?: number;
}): DetachedSync {
  let received = false;
  let lastRev = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const unlisten = opts.transport.onState((msg) => {
    if (msg.rev <= lastRev) return;
    lastRev = msg.rev;
    received = true;
    clearTimeout(retry);
    opts.onChange(msg);
  });
  // L'écoute peut n'être active qu'après l'envoi de la demande : on la répète jusqu'à la réponse.
  const hello = () => {
    if (received) return;
    opts.transport.sendIntent({ type: 'sync/hello' });
    retry = setTimeout(hello, opts.helloRetryMs ?? 500);
  };
  hello();
  return {
    dispatch: (intent) => opts.transport.sendIntent(intent),
    stop() {
      clearTimeout(retry);
      unlisten();
    },
  };
}
