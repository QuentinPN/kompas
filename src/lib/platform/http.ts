import { isTauri } from '@tauri-apps/api/core';
import { fetch as tauriFetch } from '@tauri-apps/plugin-http';

// Seul point d'entrée vers plugin-http. Hors Tauri (navigateur, `pnpm dev`), `fetch` natif.

export type HttpGetJson = (url: string) => Promise<unknown>;

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`HTTP ${status}`);
    this.name = 'HttpError';
    this.status = status;
  }
}

/** GET + JSON. Lève `HttpError` pour un statut hors 2xx, l'erreur du transport sinon. */
export const httpGetJson: HttpGetJson = async (url) => {
  const doFetch = isTauri() ? tauriFetch : fetch;
  const response = await doFetch(url, { method: 'GET', headers: { Accept: 'application/json' } });
  if (!response.ok) throw new HttpError(response.status);
  return response.json();
};
