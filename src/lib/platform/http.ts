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

/**
 * GET binaire ; `onChunk` reçoit la taille de chaque morceau reçu. Au-delà de `maxBytes`, le
 * téléchargement est interrompu et la promesse rejetée.
 */
export type HttpGetBytes = (
  url: string,
  onChunk?: (bytes: number) => void,
  maxBytes?: number,
) => Promise<Uint8Array>;

export const httpGetBytes: HttpGetBytes = async (url, onChunk, maxBytes = Infinity) => {
  // Même origine que la page (jeu de données local servi par Vite en développement) : `fetch` natif.
  const sameOrigin = new URL(url, window.location.href).origin === window.location.origin;
  const doFetch = isTauri() && !sameOrigin ? tauriFetch : fetch;
  const response = await doFetch(url, { method: 'GET' });
  if (!response.ok) throw new HttpError(response.status, response.headers);
  if (!response.body) {
    const data = new Uint8Array(await response.arrayBuffer());
    if (data.length > maxBytes) throw new Error(`${url}: larger than ${maxBytes} bytes`);
    onChunk?.(data.length);
    return data;
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error(`${url}: larger than ${maxBytes} bytes`);
    }
    onChunk?.(value.length);
  }
  const data = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.length;
  }
  return data;
};

/** File d'attente : chaque tâche démarre quand la précédente est finie, même en échec. */
export function createSerialQueue(): <T>(run: () => Promise<T>) => Promise<T> {
  let queue: Promise<unknown> = Promise.resolve();
  return (run) => {
    const result = queue.then(run, run);
    queue = result.catch(() => undefined);
    return result;
  };
}

// Une requête à la fois vers l'API limitée : pas de rafale à la reprise après une pause.
const serialized = createSerialQueue();

/** GET + JSON. Lève `HttpError` pour un statut hors 2xx, l'erreur du transport sinon. */
export const httpGetJson: HttpGetJson = (url) => {
  const doFetch = isTauri() ? tauriFetch : fetch;
  const limited = new URL(url).hostname === 'ganymede-app.com';
  const get = async (): Promise<unknown> => {
    if (limited) await throttle();
    const response = await doFetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (limited) recordRateLimit(response.headers, response.status);
    if (!response.ok) throw new HttpError(response.status, response.headers);
    return response.json();
  };
  return limited ? serialized(get) : get();
};
