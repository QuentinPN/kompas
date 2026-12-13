import { isTauri } from '@tauri-apps/api/core';
import { getAllWindows, getCurrentWindow, Window } from '@tauri-apps/api/window';
import { WebviewWindow } from '@tauri-apps/api/webviewWindow';
import { LogicalPosition } from '@tauri-apps/api/dpi';
import { exit } from '@tauri-apps/plugin-process';
import { ghostHash } from '../tabs';

// Seul point d'entrée vers l'API fenêtre de Tauri. Hors Tauri (navigateur, `pnpm dev`),
// les appels sont sans effet pour que l'interface reste affichable.

/** Applique « toujours au premier plan » à toutes les fenêtres de l'application. */
export async function setAlwaysOnTop(on: boolean): Promise<void> {
  if (!isTauri()) return;
  const windows = await getAllWindows();
  await Promise.all(windows.map((w) => w.setAlwaysOnTop(on)));
}

export async function minimize(): Promise<void> {
  if (!isTauri()) return;
  await getCurrentWindow().minimize();
}

export async function close(): Promise<void> {
  if (!isTauri()) return;
  await getCurrentWindow().close();
}

export async function startDrag(): Promise<void> {
  if (!isTauri()) return;
  await getCurrentWindow().startDragging();
}

/** Vrai si l'application peut ouvrir d'autres fenêtres (pas dans un simple navigateur). */
export function canCreateWindows(): boolean {
  return isTauri();
}

/** Label de la fenêtre courante (`main` hors Tauri). */
export function currentWindowLabel(): string {
  return isTauri() ? getCurrentWindow().label : 'main';
}

export type GuideWindowSpec = {
  label: string;
  /** Page de l'application, relative (`index.html#detached=…`). */
  url: string;
  title: string;
  alwaysOnTop: boolean;
  /** Coin haut-gauche en pixels logiques de l'écran (curseur lors d'un glisser hors fenêtre). */
  at?: { x: number; y: number };
};

/** Résout à la création de la fenêtre, rejette si Tauri ne peut pas l'ouvrir (ou après `timeoutMs`). */
function whenCreated(win: WebviewWindow, timeoutMs?: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer =
      timeoutMs === undefined
        ? undefined
        : setTimeout(() => reject(new Error('Création de la fenêtre trop longue')), timeoutMs);
    void win.once('tauri://created', () => {
      clearTimeout(timer);
      resolve();
    });
    void win.once<unknown>('tauri://error', (e) => {
      clearTimeout(timer);
      reject(new Error(String(e.payload)));
    });
  });
}

/** Crée une fenêtre de guide détachée, sans cadre et transparente comme la fenêtre principale. */
export function createGuideWindow(spec: GuideWindowSpec): Promise<void> {
  if (!isTauri()) return Promise.resolve();
  return whenCreated(
    new WebviewWindow(spec.label, {
      url: spec.url,
      title: spec.title,
      width: 300,
      height: 400,
      minWidth: 220,
      minHeight: 260,
      decorations: false,
      transparent: true,
      shadow: false,
      alwaysOnTop: spec.alwaysOnTop,
      resizable: true,
      ...(spec.at ? { x: spec.at.x, y: spec.at.y } : { center: true }),
    }),
  );
}

// --- Fantôme d'onglet ---------------------------------------------------------------------------
// Pendant qu'un onglet est glissé hors de la fenêtre, une petite fenêtre native suit le curseur
// (une fenêtre de la page serait rognée par la fenêtre principale). Elle est transparente aux
// clics et ne prend jamais le focus. Les appels ne font que fixer l'état voulu ; `syncGhost`
// l'applique à la vraie fenêtre, un pas à la fois, pour qu'aucune création ne se chevauche et
// qu'un fantôme créé après la fin du glisser soit détruit aussitôt.

/** Label de la fenêtre fantôme (aussi dans la liste d'exclusion de window-state, src-tauri/src/lib.rs). */
export const DRAG_GHOST_LABEL = 'drag-ghost';
const GHOST_SIZE = { width: 200, height: 34 };
/** Au-delà, la création du fantôme est abandonnée : le glisser continue sans fantôme. */
const GHOST_CREATE_TIMEOUT_MS = 3000;

type Point = { x: number; y: number };

/** `null` : pas de fantôme ; sinon le titre et la position voulus, et s'il doit être visible. */
let wantedGhost: { title: string; at: Point; visible: boolean } | null = null;
let ghostWindow: WebviewWindow | null = null;
let ghostVisible = false;
/** Création impossible : le glisser continue sans fantôme jusqu'à sa fin. */
let ghostFailed = false;
let syncing: Promise<void> | null = null;
let resync = false;

async function createGhost(title: string, at: Point): Promise<WebviewWindow> {
  // Un fantôme resté d'un rechargement de la page (HMR) bloquerait le label.
  await (await Window.getByLabel(DRAG_GHOST_LABEL))?.destroy();
  const win = new WebviewWindow(DRAG_GHOST_LABEL, {
    url: `index.html${ghostHash(title)}`,
    title,
    ...GHOST_SIZE,
    x: at.x,
    y: at.y,
    decorations: false,
    transparent: true,
    shadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    focus: false,
    focusable: false,
  });
  try {
    await whenCreated(win, GHOST_CREATE_TIMEOUT_MS);
    await win.setIgnoreCursorEvents(true);
  } catch (error) {
    await win.destroy().catch(() => {});
    await destroyWindow(DRAG_GHOST_LABEL).catch(() => {});
    throw error;
  }
  return win;
}

/** Un pas de synchronisation : amène la vraie fenêtre vers l'état voulu. */
async function stepGhost(): Promise<void> {
  const wanted = wantedGhost;
  if (!wanted) {
    ghostFailed = false;
    // La référence n'est lâchée qu'une fois la fenêtre détruite : en cas d'échec, un appel
    // suivant réessaie au lieu de laisser un fantôme orphelin.
    if (ghostWindow) {
      await ghostWindow.destroy();
      ghostWindow = null;
      ghostVisible = false;
    }
  } else if (ghostFailed) {
    return;
  } else if (!wanted.visible) {
    if (ghostWindow && ghostVisible) {
      ghostVisible = false;
      await ghostWindow.hide();
    }
  } else if (!ghostWindow) {
    try {
      ghostWindow = await createGhost(wanted.title, wanted.at);
      ghostVisible = true;
    } catch (error) {
      ghostFailed = true;
      throw error;
    }
    // Le glisser a pu se terminer ou bouger pendant la création : on relit l'état voulu.
    resync = true;
  } else {
    await ghostWindow.setPosition(new LogicalPosition(wanted.at.x, wanted.at.y));
    if (!ghostVisible) {
      ghostVisible = true;
      await ghostWindow.show();
    }
  }
}

/**
 * Répète les pas tant que l'état voulu a changé. Une erreur ne doit pas empêcher la destruction
 * demandée entre-temps : elle est retentée une fois, puis la première erreur est relancée.
 */
async function applyGhost(): Promise<void> {
  let firstError: unknown;
  let failed = false;
  let retried = false;
  do {
    resync = false;
    try {
      await stepGhost();
    } catch (error) {
      if (!failed) firstError = error;
      failed = true;
      if (!wantedGhost && ghostWindow && !retried) {
        retried = true;
        resync = true;
      }
    }
  } while (resync);
  if (failed) throw firstError;
}

function syncGhost(): Promise<void> {
  if (syncing) {
    resync = true;
    return syncing;
  }
  syncing = applyGhost().finally(() => {
    syncing = null;
  });
  return syncing;
}

/**
 * Montre le fantôme `title` avec son coin haut-gauche en `at` (pixels logiques de l'écran), ou le
 * déplace s'il est déjà là. Peut être appelé à chaque mouvement du curseur, sans attendre.
 */
export function showDragGhost(title: string, at: Point): Promise<void> {
  if (!isTauri()) return Promise.resolve();
  wantedGhost = { title, at, visible: true };
  return syncGhost();
}

/** Cache le fantôme sans le détruire (le curseur est revenu dans la fenêtre). */
export function hideDragGhost(): Promise<void> {
  if (!isTauri() || !wantedGhost) return Promise.resolve();
  wantedGhost = { ...wantedGhost, visible: false };
  return syncGhost();
}

/** Fin du glisser : détruit le fantôme, même s'il est en cours de création. */
export function destroyDragGhost(): Promise<void> {
  if (!isTauri()) return Promise.resolve();
  wantedGhost = null;
  return ghostWindow || syncing ? syncGhost() : Promise.resolve();
}

/** Ferme une fenêtre sans passer par `onCloseRequested` (fermeture décidée par l'application). */
export async function destroyWindow(label: string): Promise<void> {
  if (!isTauri()) return;
  await (await Window.getByLabel(label))?.destroy();
}

export async function focusWindow(label: string): Promise<void> {
  if (!isTauri()) return;
  const win = await Window.getByLabel(label);
  if (!win) return;
  await win.unminimize();
  await win.setFocus();
}

function onCurrentWindow(subscribe: (w: Window) => Promise<() => void>): () => void {
  if (!isTauri()) return () => {};
  let stopped = false;
  const pending = subscribe(getCurrentWindow());
  return () => {
    if (stopped) return;
    stopped = true;
    void pending.then((un) => un()).catch(() => {});
  };
}

/**
 * Demande de fermeture de la fenêtre courante (✕ système, Alt+F4) : la fermeture par défaut est
 * annulée et `handler` décide (quitter l'application, rendre l'onglet…).
 */
export function onCloseRequested(handler: () => void | Promise<void>): () => void {
  return onCurrentWindow((w) =>
    w.onCloseRequested(async (event) => {
      event.preventDefault();
      await handler();
    }),
  );
}

/** La fenêtre courante prend le focus. */
export function onFocused(cb: () => void): () => void {
  return onCurrentWindow((w) =>
    w.onFocusChanged(({ payload }) => {
      if (payload) cb();
    }),
  );
}

/** Quitte l'application (toutes les fenêtres). */
export async function exitApp(): Promise<void> {
  if (!isTauri()) return;
  await exit(0);
}
