import { isTauri } from '@tauri-apps/api/core';
import { getAllWindows, getCurrentWindow } from '@tauri-apps/api/window';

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
