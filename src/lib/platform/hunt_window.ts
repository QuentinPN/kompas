import { isTauri } from '@tauri-apps/api/core';
import { WebviewWindow } from '@tauri-apps/api/webviewWindow';
import { t } from '../i18n';

// Fenêtre de la chasse au trésor : l'outil DofusDB dans une fenêtre à part. Hors Tauri
// (navigateur, `pnpm dev`), les appels sont sans effet. La position et la taille sont
// restaurées par le plugin window-state, qui suit toutes les fenêtres par leur label.

export const HUNT_LABEL = 'hunt';
export const HUNT_URL = 'https://dofusdb.fr/fr/tools/treasure-hunt';

let opening: Promise<void> | null = null;

function create(alwaysOnTop: boolean): Promise<void> {
  const win = new WebviewWindow(HUNT_LABEL, {
    url: HUNT_URL,
    title: t('hunt.windowTitle'),
    width: 360,
    height: 560,
    resizable: true,
    decorations: true,
    alwaysOnTop,
  });
  return new Promise((resolve, reject) => {
    void win.once('tauri://created', () => resolve());
    void win.once<string>('tauri://error', (e) => reject(new Error(String(e.payload))));
  });
}

async function openOrFocus(alwaysOnTop: boolean): Promise<void> {
  const existing = await WebviewWindow.getByLabel(HUNT_LABEL);
  if (!existing) return create(alwaysOnTop);
  await existing.setAlwaysOnTop(alwaysOnTop);
  await existing.unminimize();
  await existing.show();
  await existing.setFocus();
}

/** Ouvre la fenêtre de chasse, ou la remet au premier plan si elle existe déjà. */
export function openHuntWindow(alwaysOnTop: boolean): Promise<void> {
  if (!isTauri()) return Promise.resolve();
  // Deux clics rapprochés ne doivent pas créer deux fois le même label.
  opening ??= openOrFocus(alwaysOnTop).finally(() => {
    opening = null;
  });
  return opening;
}

/** Applique « toujours au premier plan » à la fenêtre de chasse si elle est ouverte. */
export async function setHuntAlwaysOnTop(on: boolean): Promise<void> {
  if (!isTauri()) return;
  const win = await WebviewWindow.getByLabel(HUNT_LABEL);
  await win?.setAlwaysOnTop(on);
}
