import type { TabRef } from './types';

// Guide « contrôlé » : celui sur lequel agissent les boutons latéraux et les raccourcis globaux
// (design §9). Réducteur pur ; l'appelant fournit `tabs` et `mainActive` à jour, c'est-à-dire
// déjà recalculés après la fermeture d'un onglet.

export type ControlledState = {
  controlled: TabRef | null;
  tabs: TabRef[];
  mainActive: TabRef | null;
};

export type ControlledEvent =
  /** Clic, défilement, changement d'étape ou d'onglet dans une vue de guide. */
  | { type: 'interact'; tab: TabRef }
  /** Un onglet de guide vient d'être fermé. */
  | { type: 'closed'; tab: TabRef }
  /** Une fenêtre a pris le focus : son guide pour une fenêtre détachée, `null` sinon (Dofus…). */
  | { type: 'focusWindow'; tab: TabRef | null };

export function sameTab(a: TabRef | null, b: TabRef | null): boolean {
  return a !== null && b !== null && a.windowLabel === b.windowLabel && a.tabId === b.tabId;
}

function isOpen(tabs: TabRef[], tab: TabRef | null): boolean {
  return tabs.some((t) => sameTab(t, tab));
}

function take(state: ControlledState, tab: TabRef | null): ControlledState {
  if (tab === null || !isOpen(state.tabs, tab)) return state;
  return { ...state, controlled: tab };
}

export function controlledReducer(state: ControlledState, ev: ControlledEvent): ControlledState {
  switch (ev.type) {
    case 'interact':
    case 'focusWindow':
      return take(state, ev.tab);
    case 'closed': {
      const tabs = state.tabs.filter((t) => !sameTab(t, ev.tab));
      const mainActive = sameTab(state.mainActive, ev.tab) ? null : state.mainActive;
      let controlled = state.controlled;
      if (controlled === null || !isOpen(tabs, controlled)) {
        controlled = mainActive !== null && isOpen(tabs, mainActive) ? mainActive : null;
      }
      return { controlled, tabs, mainActive };
    }
  }
}
