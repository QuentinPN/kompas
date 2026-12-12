import { isTauri } from '@tauri-apps/api/core';
import { getAllWindows, getCurrentWindow, Window } from '@tauri-apps/api/window';
import { WebviewWindow } from '@tauri-apps/api/webviewWindow';
import { exit } from '@tauri-apps/plugin-process';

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

/** Crée une fenêtre de guide détachée, sans cadre et transparente comme la fenêtre principale. */
export function createGuideWindow(spec: GuideWindowSpec): Promise<void> {
  if (!isTauri()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const win = new WebviewWindow(spec.label, {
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
    });
    void win.once('tauri://created', () => resolve());
    void win.once<unknown>('tauri://error', (e) => reject(new Error(String(e.payload))));
  });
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
