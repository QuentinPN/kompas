// Respect de la limite de l'API des guides (30 requêtes/minute) : délai de reprise après un 429
// et pause préventive quand le quota restant est presque épuisé.

type HeaderReader = Pick<Headers, 'get'>;

const DEFAULT_WAIT_MS = 60_000;
const MAX_RETRY_AFTER_MS = 65_000;
const MAX_429_ATTEMPTS = 3;
const LOW_REMAINING = 2;
// Au-delà, `x-ratelimit-reset` est un horodatage Unix (secondes) et non un délai.
const EPOCH_SECONDS = 1e9;

const seconds = (headers: HeaderReader, name: string): number | null => {
  const raw = headers.get(name);
  const n = raw === null || raw.trim() === '' ? NaN : Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Délai avant de rejouer, ou `null` s'il ne faut pas rejouer. `attempt` : tentatives déjà faites. */
export function retryDelayMs(
  status: number,
  headers: HeaderReader,
  attempt: number,
): number | null {
  if (status !== 429 || attempt >= MAX_429_ATTEMPTS) return null;
  const retryAfter = seconds(headers, 'retry-after');
  return retryAfter === null ? DEFAULT_WAIT_MS : Math.min(retryAfter * 1000, MAX_RETRY_AFTER_MS);
}

type WaitListener = (secondsLeft: number) => void;
const listeners = new Set<WaitListener>();

/** Notifie les secondes restantes pendant une pause (0 à la reprise). Retourne le désabonnement. */
export function onRateLimitWait(listener: WaitListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Attend `ms` en notifiant chaque seconde le temps restant. */
export async function waitRateLimit(ms: number): Promise<void> {
  const end = Date.now() + ms;
  for (let left = end - Date.now(); left > 0; left = end - Date.now()) {
    for (const listener of listeners) listener(Math.ceil(left / 1000));
    await new Promise((resolve) => setTimeout(resolve, Math.min(left, 1000)));
  }
  for (const listener of listeners) listener(0);
}

let resumeAt = 0;

/** À appeler avec chaque réponse : programme une pause après un 429 ou si le quota est presque épuisé. */
export function recordRateLimit(headers: HeaderReader, status?: number): void {
  const wait = retryDelayMs(status ?? 0, headers, 0);
  if (wait !== null) {
    resumeAt = Math.max(resumeAt, Date.now() + wait);
    return;
  }
  const remaining = seconds(headers, 'x-ratelimit-remaining');
  if (remaining === null || remaining > LOW_REMAINING || resumeAt > Date.now()) return;
  const reset = seconds(headers, 'retry-after') ?? seconds(headers, 'x-ratelimit-reset');
  const delayMs =
    reset === null
      ? DEFAULT_WAIT_MS
      : reset >= EPOCH_SECONDS
        ? reset * 1000 - Date.now()
        : reset * 1000;
  resumeAt = Date.now() + Math.min(Math.max(delayMs, 0), MAX_RETRY_AFTER_MS);
}

/** À appeler avant chaque requête : attend la fin de la fenêtre si une pause est programmée. */
export async function throttle(): Promise<void> {
  const ms = resumeAt - Date.now();
  if (ms > 0) await waitRateLimit(ms);
}

export const resetThrottle = (): void => {
  resumeAt = 0;
};
