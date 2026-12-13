import { controlledReducer, sameTab, type ControlledEvent } from './controlled';
import type { TabRef } from './types';

// Onglets de guide (design §7). Opérations pures sur `TabsState`, appliquées par la fenêtre
// principale (seul écrivain, voir sync.ts) et persistées dans `tabs.json`.
// Une fenêtre détachée contient exactement un onglet ; son label est `guide-<tabId>` et l'onglet
// garde son identifiant quand il est détaché, remis ou restauré au lancement.

export const MAIN_WINDOW = 'main';
const DETACHED_PREFIX = 'guide-';
const TAB_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Cible d'un lien `guide-step` à appliquer dès que le guide de l'onglet est chargé. */
export type LinkTarget = { stepId: number | null; step: number | null };

/** L'étape courante n'est pas dans l'onglet : elle vit dans la progression du profil. */
export type Tab = { id: string; guideId: number; target?: LinkTarget };

export type TabsState = {
  /** Onglets de la fenêtre principale, dans l'ordre de la barre. */
  tabs: Tab[];
  activeId: string | null;
  /** Un onglet par fenêtre détachée. */
  detached: Tab[];
  controlled: TabRef | null;
};

export const EMPTY_TABS: TabsState = { tabs: [], activeId: null, detached: [], controlled: null };

export const detachedLabel = (tabId: string): string => `${DETACHED_PREFIX}${tabId}`;

export const isValidTabId = (id: unknown): id is string =>
  typeof id === 'string' && TAB_ID.test(id);

/** Identifiant d'onglet d'une fenêtre détachée (`#detached=<tabId>`), `null` pour la fenêtre principale. */
export function parseDetachedHash(hash: string): string | null {
  const id = new URLSearchParams(hash.replace(/^#/, '')).get('detached');
  return isValidTabId(id) ? id : null;
}

/** Fenêtre fantôme montrée sous le curseur pendant un glisser d'onglet hors de la fenêtre. */
export const ghostHash = (title: string): string => `#ghost=${encodeURIComponent(title)}`;

/** Titre de l'onglet d'une fenêtre fantôme (`#ghost=<titre>`), `null` pour toute autre fenêtre. */
export const parseGhostHash = (hash: string): string | null =>
  new URLSearchParams(hash.replace(/^#/, '')).get('ghost');

/** Décalage entre le curseur et le coin haut-gauche de la fenêtre détachée (barre de titre sous la main). */
const DETACH_OFFSET = { x: 60, y: 14 };

/** Coin haut-gauche de la fenêtre détachée (et de son fantôme) pour un curseur en `screenX`/`screenY`. */
export const detachOrigin = (screenX: number, screenY: number): { x: number; y: number } => ({
  x: Math.round(screenX - DETACH_OFFSET.x),
  y: Math.round(screenY - DETACH_OFFSET.y),
});

export function refOf(state: TabsState, tabId: string): TabRef | null {
  if (state.tabs.some((t) => t.id === tabId)) return { windowLabel: MAIN_WINDOW, tabId };
  if (state.detached.some((t) => t.id === tabId))
    return { windowLabel: detachedLabel(tabId), tabId };
  return null;
}

export function allRefs(state: TabsState): TabRef[] {
  return [
    ...state.tabs.map((t) => ({ windowLabel: MAIN_WINDOW, tabId: t.id })),
    ...state.detached.map((t) => ({ windowLabel: detachedLabel(t.id), tabId: t.id })),
  ];
}

export function findTab(state: TabsState, tabId: string): Tab | undefined {
  return state.tabs.find((t) => t.id === tabId) ?? state.detached.find((t) => t.id === tabId);
}

function mainActiveRef(state: TabsState): TabRef | null {
  return state.activeId === null ? null : { windowLabel: MAIN_WINDOW, tabId: state.activeId };
}

/**
 * Applique le réducteur du guide contrôlé sur un état d'onglets déjà à jour (clic, défilement,
 * focus d'une fenêtre détachée, fermeture : voir `controlledReducer`).
 */
export function controlTab(state: TabsState, ev: ControlledEvent): TabsState {
  const next = controlledReducer(
    { controlled: state.controlled, tabs: allRefs(state), mainActive: mainActiveRef(state) },
    ev,
  );
  return next.controlled === state.controlled ? state : { ...state, controlled: next.controlled };
}

export function activateTab(state: TabsState, tabId: string): TabsState {
  if (!state.tabs.some((t) => t.id === tabId)) return state;
  return controlTab(
    { ...state, activeId: tabId },
    { type: 'interact', tab: { windowLabel: MAIN_WINDOW, tabId } },
  );
}

/**
 * Ouvre le guide dans un nouvel onglet `newId` de la fenêtre principale, ou réutilise l'onglet
 * qui l'affiche déjà (dans la fenêtre principale ou dans une fenêtre détachée).
 */
export function openTab(
  state: TabsState,
  guideId: number,
  newId: string,
  target?: LinkTarget,
): { state: TabsState; tabId: string } {
  const withTarget = (t: Tab): Tab => (target ? { ...t, target } : t);
  const inDetached = state.detached.find((t) => t.guideId === guideId);
  if (inDetached) {
    const next = {
      ...state,
      detached: state.detached.map((t) => (t === inDetached ? withTarget(t) : t)),
    };
    const tab = { windowLabel: detachedLabel(inDetached.id), tabId: inDetached.id };
    return { state: controlTab(next, { type: 'interact', tab }), tabId: inDetached.id };
  }
  const existing = state.tabs.find((t) => t.guideId === guideId);
  const tabs = existing
    ? state.tabs.map((t) => (t === existing ? withTarget(t) : t))
    : [...state.tabs, withTarget({ id: newId, guideId })];
  const tabId = existing?.id ?? newId;
  return { state: activateTab({ ...state, tabs }, tabId), tabId };
}

/** Onglet à activer quand l'onglet `index` quitte la barre : voisin de droite, sinon de gauche. */
function neighbourId(tabs: Tab[], index: number): string | null {
  return tabs[index + 1]?.id ?? tabs[index - 1]?.id ?? null;
}

/** Retire l'onglet de la fenêtre principale ; le contrôle est recalculé par l'appelant. */
function removeFromMain(state: TabsState, tabId: string): TabsState {
  const index = state.tabs.findIndex((t) => t.id === tabId);
  if (index < 0) return state;
  const activeId = state.activeId === tabId ? neighbourId(state.tabs, index) : state.activeId;
  return { ...state, tabs: state.tabs.filter((t) => t.id !== tabId), activeId };
}

export function closeTab(state: TabsState, tabId: string): TabsState {
  const ref = refOf(state, tabId);
  if (ref === null) return state;
  const next =
    ref.windowLabel === MAIN_WINDOW
      ? removeFromMain(state, tabId)
      : { ...state, detached: state.detached.filter((t) => t.id !== tabId) };
  return controlTab(next, { type: 'closed', tab: ref });
}

export function closeOtherTabs(state: TabsState, tabId: string): TabsState {
  if (!state.tabs.some((t) => t.id === tabId)) return state;
  const others = state.tabs.filter((t) => t.id !== tabId).map((t) => t.id);
  return activateTab(
    others.reduce((s, id) => closeTab(s, id), state),
    tabId,
  );
}

/** Déplace l'onglet `from` à la position `to` (bornée) de la barre. */
export function moveTab(state: TabsState, from: number, to: number): TabsState {
  const moved = state.tabs[from];
  if (moved === undefined) return state;
  const rest = state.tabs.filter((_, i) => i !== from);
  const at = Math.min(Math.max(to, 0), rest.length);
  if (at === from) return state;
  return { ...state, tabs: [...rest.slice(0, at), moved, ...rest.slice(at)] };
}

export function duplicateTab(state: TabsState, tabId: string, newId: string): TabsState {
  const source = findTab(state, tabId);
  if (!source || findTab(state, newId)) return state;
  const copy: Tab = { id: newId, guideId: source.guideId };
  const index = state.tabs.findIndex((t) => t.id === tabId);
  const tabs =
    index < 0
      ? [...state.tabs, copy]
      : [...state.tabs.slice(0, index + 1), copy, ...state.tabs.slice(index + 1)];
  return activateTab({ ...state, tabs }, newId);
}

/** Sort l'onglet dans sa propre fenêtre (`guide-<tabId>`), qui prend le contrôle. */
export function detachTab(state: TabsState, tabId: string): TabsState {
  const tab = state.tabs.find((t) => t.id === tabId);
  if (!tab) return state;
  const closed = controlTab(
    { ...removeFromMain(state, tabId), detached: [...state.detached, tab] },
    { type: 'closed', tab: { windowLabel: MAIN_WINDOW, tabId } },
  );
  return controlTab(closed, {
    type: 'interact',
    tab: { windowLabel: detachedLabel(tabId), tabId },
  });
}

/** Remet un onglet détaché à la fin de la barre principale, actif et contrôlé. */
export function attachTab(state: TabsState, tabId: string): TabsState {
  const tab = state.detached.find((t) => t.id === tabId);
  if (!tab) return state;
  const closed = controlTab(
    {
      ...state,
      detached: state.detached.filter((t) => t.id !== tabId),
      tabs: [...state.tabs, tab],
    },
    { type: 'closed', tab: { windowLabel: detachedLabel(tabId), tabId } },
  );
  return activateTab(closed, tabId);
}

export function setTabTarget(
  state: TabsState,
  tabId: string,
  target: LinkTarget | null,
): TabsState {
  const update = (list: Tab[]) =>
    list.map((t) => {
      if (t.id !== tabId) return t;
      const { target: _old, ...rest } = t;
      return target ? { ...rest, target } : rest;
    });
  if (!findTab(state, tabId)) return state;
  return { ...state, tabs: update(state.tabs), detached: update(state.detached) };
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const positiveIntOrNull = (v: unknown): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : null;

function parseTab(v: unknown): Tab | null {
  if (!isRecord(v) || !isValidTabId(v.id)) return null;
  if (typeof v.guideId !== 'number' || !Number.isInteger(v.guideId) || v.guideId <= 0) return null;
  const tab: Tab = { id: v.id, guideId: v.guideId };
  if (isRecord(v.target)) {
    tab.target = {
      stepId: positiveIntOrNull(v.target.stepId),
      step: positiveIntOrNull(v.target.step),
    };
  }
  return tab;
}

/** Valide l'état relu de `tabs.json` (absent, ancien ou corrompu) et répare les références. */
export function normalizeTabs(raw: unknown): TabsState {
  if (!isRecord(raw)) return EMPTY_TABS;
  const seen = new Set<string>();
  const parseList = (v: unknown): Tab[] =>
    (Array.isArray(v) ? v : []).flatMap((item) => {
      const tab = parseTab(item);
      if (!tab || seen.has(tab.id)) return [];
      seen.add(tab.id);
      return [tab];
    });
  const tabs = parseList(raw.tabs);
  const detached = parseList(raw.detached);
  if (tabs.length === 0 && detached.length === 0) return EMPTY_TABS;

  const activeId = tabs.some((t) => t.id === raw.activeId)
    ? (raw.activeId as string)
    : (tabs[0]?.id ?? null);
  const state: TabsState = { tabs, activeId, detached, controlled: null };
  const saved =
    isRecord(raw.controlled) && isValidTabId(raw.controlled.tabId) ? raw.controlled : null;
  const savedRef = saved ? refOf(state, saved.tabId as string) : null;
  const controlled =
    savedRef && saved && sameTab(savedRef, saved as TabRef) ? savedRef : mainActiveRef(state);
  return { ...state, controlled };
}
