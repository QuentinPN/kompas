import { sameTab } from '../controlled';
import { t } from '../i18n';
import { tauriTransport } from '../platform/events';
import { openStore, STORE_FILES } from '../platform/store';
import { currentWindowLabel } from '../platform/window';
import { DEFAULT_PROFILE_ID, loadProfiles, saveProfiles } from '../storage/profiles';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../storage/settings';
import {
  createDetachedSync,
  createMainSync,
  type AppState,
  type ChangeCause,
  type DetachedSync,
  type Intent,
  type MainSync,
  type StateMessage,
} from '../sync';
import { EMPTY_TABS, MAIN_WINDOW, normalizeTabs, refOf, type TabsState } from '../tabs';
import type { GuideProgress, Profile, Settings, TabRef } from '../types';
import { applyGuidesVersion, guides } from './guides.svelte';
import { showToast } from './toast.svelte';

// Cœur de l'état applicatif, partagé par toutes les vues. Voir index.ts pour l'API publique.

const TABS_KEY = 'tabs';

class AppStore {
  /** Dernier état connu (appliqué ici dans la fenêtre principale, reçu dans une fenêtre détachée). */
  state = $state.raw<AppState>({
    settings: DEFAULT_SETTINGS,
    profiles: [{ id: DEFAULT_PROFILE_ID, name: 'Principal', progress: {} }],
    tabs: EMPTY_TABS,
  });
  /** Vrai une fois l'état chargé (principale) ou reçu (détachée). */
  ready = $state(false);
  /** Raccourcis globaux refusés par le système (déjà pris, invalides) ; fenêtre principale. */
  shortcutFailures = $state<string[]>([]);
  role: 'main' | 'detached' = 'main';
  windowLabel = MAIN_WINDOW;
}

export const app = new AppStore();

let sync: MainSync | DetachedSync | null = null;

/** Envoie une intention : appliquée ici dans la fenêtre principale, transmise sinon. */
export function dispatch(intent: Intent): void {
  sync?.dispatch(intent);
}

export function isMainWindow(): boolean {
  return app.role === 'main';
}

// --- Sélecteurs (réactifs dans un composant) ---------------------------------------------------

export function settings(): Settings {
  return app.state.settings;
}

export function activeProfile(): Profile {
  const { profiles, settings } = app.state;
  return (profiles.find((p) => p.id === settings.activeProfileId) ?? profiles[0]) as Profile;
}

export function progressOf(guideId: number): GuideProgress | undefined {
  return activeProfile().progress[guideId];
}

export function tabsState(): TabsState {
  return app.state.tabs;
}

/** Nombre de guides ouverts, toutes fenêtres confondues. */
export function openGuideCount(): number {
  const { tabs, detached } = app.state.tabs;
  return tabs.length + detached.length;
}

export function isControlled(ref: TabRef | null): boolean {
  return sameTab(app.state.tabs.controlled, ref);
}

/** Référence d'un onglet dans sa fenêtre actuelle. */
export function tabRef(tabId: string): TabRef | null {
  return refOf(app.state.tabs, tabId);
}

// --- Application de l'état ----------------------------------------------------------------------

const FONT_SIZES: Record<Settings['fontSize'], string> = { s: '13px', m: '14px', l: '16px' };

/** Opacité et taille de police : à appliquer dans chaque fenêtre (chacune a son document). */
function applyAppearance(s: Settings): void {
  document.documentElement.style.setProperty('--opacity', String(s.opacity));
  document.body.style.fontSize = FONT_SIZES[s.fontSize];
}

function receive(msg: StateMessage, prev: AppState | null): void {
  app.state = msg.state;
  if (msg.guidesVersion !== undefined) applyGuidesVersion(msg.guidesVersion);
  if (!prev || prev.settings !== msg.state.settings) applyAppearance(msg.state.settings);
  const toast = msg.toast;
  if (toast && toast.windowLabel === app.windowLabel) {
    showToast(t('reader.stepToast', { n: toast.step, m: toast.stepCount }));
  }
}

/** Effets propres à la fenêtre principale, branchés par `main_window.ts`. */
export type MainEffects = (next: AppState, prev: AppState | null, cause?: ChangeCause) => void;

/** Charge l'état persistant et fait de cette fenêtre l'unique écrivain. */
export async function initMainState(effects: MainEffects): Promise<MainSync> {
  const [settingsStore, profilesStore, tabsStore] = await Promise.all([
    openStore(STORE_FILES.settings),
    openStore(STORE_FILES.profiles),
    openStore(STORE_FILES.tabs),
  ]);
  const [loadedSettings, profiles, tabs] = await Promise.all([
    loadSettings(settingsStore),
    loadProfiles(profilesStore),
    tabsStore.get<unknown>(TABS_KEY).then(normalizeTabs),
  ]);
  const activeProfileId = profiles.some((p) => p.id === loadedSettings.activeProfileId)
    ? loadedSettings.activeProfileId
    : (profiles[0] as Profile).id;
  const initial: AppState = {
    settings: { ...loadedSettings, activeProfileId },
    profiles,
    tabs,
  };

  app.role = 'main';
  app.windowLabel = MAIN_WINDOW;
  const main = createMainSync({
    initial,
    transport: tauriTransport,
    guidesVersion: () => guides.version,
    persist: {
      settings: (s) => saveSettings(settingsStore, s),
      profiles: (p) => saveProfiles(profilesStore, p),
      tabs: (value) => tabsStore.set(TABS_KEY, value),
    },
    onChange: (msg, prev, cause) => {
      receive(msg, prev);
      effects(msg.state, prev, cause);
    },
  });
  sync = main;
  receive({ state: initial, rev: 0 }, null);
  effects(initial, null);
  app.ready = true;
  return main;
}

/** Fenêtre détachée : reçoit l'état de la fenêtre principale et lui envoie ses intentions. */
export function initDetachedState(): DetachedSync {
  app.role = 'detached';
  app.windowLabel = currentWindowLabel();
  let prev: AppState | null = null;
  const detached = createDetachedSync({
    transport: tauriTransport,
    onChange: (msg) => {
      receive(msg, prev);
      prev = msg.state;
      app.ready = true;
    },
  });
  sync = detached;
  return detached;
}
