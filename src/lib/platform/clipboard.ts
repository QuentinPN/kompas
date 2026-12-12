import { isTauri } from '@tauri-apps/api/core';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';

// Seul point d'entrée vers plugin-clipboard-manager. Hors Tauri, API du navigateur.

export async function copyToClipboard(text: string): Promise<void> {
  if (isTauri()) await writeText(text);
  else await navigator.clipboard.writeText(text);
}
