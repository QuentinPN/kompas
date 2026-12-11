import { isTauri } from '@tauri-apps/api/core';
import { relaunch } from '@tauri-apps/plugin-process';
import { check, type Update } from '@tauri-apps/plugin-updater';

// Seul point d'entrée vers plugin-updater. Hors Tauri (navigateur, `pnpm dev`) : jamais de mise à jour.

export type UpdateInfo = { version: string; notes: string };

/** Mise à jour trouvée par le dernier `checkForUpdate`, prête à être installée. */
let pending: Update | null = null;

/** Interroge l'endpoint de mise à jour ; `null` quand l'application est à jour. Rejette si le réseau échoue. */
export async function checkForUpdate(): Promise<UpdateInfo | null> {
  if (!isTauri()) return null;
  pending = await check();
  return pending ? { version: pending.version, notes: pending.body ?? '' } : null;
}

/**
 * Télécharge et installe la mise à jour trouvée, puis relance l'application.
 * `onProgress(downloaded, total)` : octets reçus, `total` à `null` si la taille est inconnue.
 */
export async function installUpdate(
  onProgress: (downloaded: number, total: number | null) => void,
): Promise<void> {
  if (!pending) throw new Error('Aucune mise à jour à installer');
  let downloaded = 0;
  let total: number | null = null;
  await pending.downloadAndInstall((event) => {
    if (event.event === 'Started') total = event.data.contentLength ?? null;
    else if (event.event === 'Progress') downloaded += event.data.chunkLength;
    onProgress(downloaded, total);
  });
  await relaunch();
}
