import { getWithRetry } from './api';
import { DataSourceDisabledError, DOFUSDB_DISABLED } from './data_source';
import { createSerialQueue, httpGetJson, type HttpGetJson } from './platform/http';
import { openStore, STORE_FILES, type KvStore } from './platform/store';
import { report } from './report';

// Client partagé de l'API publique DofusDB (outils Boss, Grimoire…) : URL en français, listes
// paginées, requêtes espacées et cache persistant (`dofusdb.json`) relu en arrière-plan.

const API = 'https://api.dofusdb.fr';
const LANG = 'fr';
/** Taille de page maximale servie par l'API (`$limit` au-delà est ramené à 50). */
export const PAGE_SIZE = 50;
/** Écart minimal entre deux requêtes, pour ménager un service gratuit. */
const POLITE_DELAY_MS = 250;
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type QueryValue = string | number | boolean | readonly (string | number)[];
/** Paramètres de requête Feathers : `{ $select: ['id'] }` → `$select[]=id`, `{ '$sort[id]': 1 }`. */
export type Query = Readonly<Record<string, QueryValue>>;

export function dofusdbUrl(path: string, query: Query = {}): string {
  const params = new URLSearchParams({ lang: LANG });
  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) for (const v of value) params.append(`${key}[]`, String(v));
    else params.set(key, String(value));
  }
  return `${API}/${path.replace(/^\//, '')}?${params}`;
}

const queue = createSerialQueue();
let lastRequestAt = -Infinity;

/** Une requête à la fois vers DofusDB, au moins `POLITE_DELAY_MS` après la précédente. */
const politeGetJson: HttpGetJson = (url) =>
  queue(async () => {
    const wait = lastRequestAt + POLITE_DELAY_MS - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    try {
      return await httpGetJson(url);
    } finally {
      lastRequestAt = Date.now();
    }
  });

/** GET JSON sur `path` (rejoué sur erreur réseau, 5xx ou 429, voir `getWithRetry`). */
export function dofusdbGet(
  path: string,
  query: Query = {},
  getJson: HttpGetJson = politeGetJson,
): Promise<unknown> {
  if (DOFUSDB_DISABLED) return Promise.reject(new DataSourceDisabledError());
  return getWithRetry(getJson, dofusdbUrl(path, query));
}

function asPage(raw: unknown): { total: number; data: unknown[] } {
  const page = raw as { total?: unknown; data?: unknown } | null;
  if (typeof page?.total !== 'number' || !Array.isArray(page.data)) throw new Error('Invalid page');
  return { total: page.total, data: page.data };
}

/**
 * Toutes les entrées d'une liste paginée (`{ total, data }`), `PAGE_SIZE` par requête, triées par
 * `id` pour que les pages ne se chevauchent pas. `map` renvoie `null` pour écarter une entrée
 * invalide ; une entrée déjà vue (même `id`) n'est gardée qu'une fois.
 */
export async function dofusdbGetAll<T extends { id: number }>(
  path: string,
  query: Query,
  map: (raw: unknown) => T | null,
  getJson: HttpGetJson = politeGetJson,
): Promise<T[]> {
  const items = new Map<number, T>();
  for (let skip = 0; ; skip += PAGE_SIZE) {
    const page = asPage(
      await dofusdbGet(path, { '$sort[id]': 1, ...query, $limit: PAGE_SIZE, $skip: skip }, getJson),
    );
    for (const raw of page.data) {
      const item = map(raw);
      if (item !== null && !items.has(item.id)) items.set(item.id, item);
    }
    if (page.data.length === 0 || skip + PAGE_SIZE >= page.total) return [...items.values()];
  }
}

/** Entrées dont l'`id` est dans `ids` (filtre `id[$in]`), `PAGE_SIZE` ids par requête. */
export async function dofusdbGetByIds<T extends { id: number }>(
  path: string,
  ids: Iterable<number>,
  query: Query,
  map: (raw: unknown) => T | null,
  getJson: HttpGetJson = politeGetJson,
): Promise<T[]> {
  const unique = [...new Set(ids)];
  const items: T[] = [];
  for (let i = 0; i < unique.length; i += PAGE_SIZE) {
    const chunk = unique.slice(i, i + PAGE_SIZE);
    items.push(...(await dofusdbGetAll(path, { ...query, 'id[$in]': chunk }, map, getJson)));
  }
  return items;
}

export type CachedSpec<T> = {
  /** Clé dans `dofusdb.json` ; à changer quand la forme de `T` change. */
  key: string;
  load: () => Promise<T>;
  /** Contrôle de forme à la lecture : une entrée corrompue ou d'une ancienne forme est ignorée. */
  isValid: (data: unknown) => data is T;
};

export type CacheOptions<T> = {
  /** Données relues en arrière-plan après une lecture périmée. */
  onUpdate?: (data: T) => void;
  store?: Promise<KvStore>;
  now?: () => number;
};

type Entry = { savedAt: number; data: unknown };

const isEntry = (v: unknown): v is Entry =>
  typeof v === 'object' && v !== null && typeof (v as Entry).savedAt === 'number';

const inFlight = new Map<string, Promise<unknown>>();

/**
 * Stale-while-revalidate : une entrée valide de moins de 7 jours est servie telle quelle ; plus
 * vieille, elle est servie tout de suite et `load` la remplace en arrière-plan (`onUpdate` reçoit
 * le résultat, un échec est seulement journalisé) ; sans entrée valide, `load` est attendu.
 * Les chargements concurrents d'une même clé sont partagés.
 */
export async function cachedQuery<T>(
  spec: CachedSpec<T>,
  options: CacheOptions<T> = {},
): Promise<T> {
  const store = await (options.store ?? openStore(STORE_FILES.dofusdb));
  const now = options.now ?? Date.now;
  const entry = await store.get<unknown>(spec.key);
  const cached = isEntry(entry) && spec.isValid(entry.data) ? entry.data : undefined;
  const age = isEntry(entry) ? now() - entry.savedAt : Infinity;
  if (cached !== undefined && age >= 0 && age < CACHE_TTL_MS) return cached;

  let pending = inFlight.get(spec.key) as Promise<T> | undefined;
  if (!pending) {
    pending = spec
      .load()
      .then(async (data) => {
        await store.set(spec.key, { savedAt: now(), data } satisfies Entry);
        return data;
      })
      .finally(() => inFlight.delete(spec.key));
    inFlight.set(spec.key, pending);
  }
  if (cached === undefined) return pending;
  pending.then(options.onUpdate).catch(report(`DofusDB ${spec.key}`));
  return cached;
}
