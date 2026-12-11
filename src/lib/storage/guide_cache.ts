import type { Guide } from '../types';
import type { KvStore } from '../platform/store';

// Un guide par clé `guide:<id>` dans le store `guides.json`.
const PREFIX = 'guide:';
const keyOf = (id: number) => `${PREFIX}${id}`;

/** Contrôle de forme minimal : une entrée corrompue sur disque ne doit pas atteindre l'interface. */
function isGuide(v: unknown): v is Guide {
  if (typeof v !== 'object' || v === null) return false;
  const g = v as Record<string, unknown>;
  return (
    typeof g.id === 'number' &&
    typeof g.name === 'string' &&
    Array.isArray(g.steps) &&
    g.steps.every(
      (s) =>
        typeof s === 'object' && s !== null && typeof (s as { html?: unknown }).html === 'string',
    )
  );
}

export async function getCachedGuide(store: KvStore, id: number): Promise<Guide | null> {
  const guide = await store.get<unknown>(keyOf(id));
  return isGuide(guide) ? guide : null;
}

export async function cacheGuide(store: KvStore, guide: Guide): Promise<void> {
  await store.set(keyOf(guide.id), guide);
}

export async function deleteCachedGuide(store: KvStore, id: number): Promise<void> {
  await store.delete(keyOf(id));
}

export async function listCachedGuides(store: KvStore): Promise<Guide[]> {
  const keys = (await store.keys()).filter((k) => k.startsWith(PREFIX));
  const guides = await Promise.all(keys.map((k) => store.get<unknown>(k)));
  return guides.filter(isGuide);
}
