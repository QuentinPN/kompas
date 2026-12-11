import { isTauri } from '@tauri-apps/api/core';
import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { recordRateLimit, throttle } from '../rate_limit';

// Seul point d'entrée vers plugin-http. Hors Tauri (navigateur, `pnpm dev`), `fetch` natif.

export type HttpGetJson = (url: string) => Promise<unknown>;

export class HttpError extends Error {
  readonly status: number;
  readonly headers: Pick<Headers, 'get'>;

  constructor(status: number, headers: Pick<Headers, 'get'> = new Headers()) {
    super(`HTTP ${status}`);
    this.name = 'HttpError';
    this.status = status;
    this.headers = headers;
  }
}

/** GET + JSON. Lève `HttpError` pour un statut hors 2xx, l'erreur du transport sinon. */
export const httpGetJson: HttpGetJson = async (url) => {
  const doFetch = isTauri() ? tauriFetch : fetch;
  const limited = new URL(url).hostname === 'ganymede-app.com';
  if (limited) await throttle();
  const response = await doFetch(url, { method: 'GET', headers: { Accept: 'application/json' } });
  if (limited) recordRateLimit(response.headers);
  if (!response.ok) throw new HttpError(response.status, response.headers);
  return response.json();
};
