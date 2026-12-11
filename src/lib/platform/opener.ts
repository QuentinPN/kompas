import { isTauri } from '@tauri-apps/api/core';
import { openUrl } from '@tauri-apps/plugin-opener';

// Seul point d'entrée vers plugin-opener. Hors Tauri (navigateur, `pnpm dev`), nouvel onglet.

/** Ouvre une URL http(s) dans le navigateur système ; tout autre schéma est ignoré. */
export async function openExternal(url: string): Promise<void> {
  if (!/^https?:\/\//i.test(url)) return;
  if (isTauri()) await openUrl(url);
  else window.open(url, '_blank', 'noopener,noreferrer');
}
