import { isTauri } from '@tauri-apps/api/core';
import { Store } from '@tauri-apps/plugin-store';

// Seul point d'entrée vers plugin-store. Le reste de l'application dépend de `KvStore`,
// remplaçable par `createMemoryStore()` dans les tests (aucun Tauri requis).

export interface KvStore {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

export const STORE_FILES = {
  settings: 'settings.json',
  profiles: 'profiles.json',
  tabs: 'tabs.json',
  guides: 'guides.json',
  /** Ancien cache des réponses DofusDB, vidé au démarrage (voir data_source.ts). */
  dofusdb: 'dofusdb.json',
} as const;

/** Store en mémoire. Les valeurs sont copiées, comme après un aller-retour sur disque. */
export function createMemoryStore(): KvStore {
  const data = new Map<string, unknown>();
  return {
    async get<T>(key: string) {
      return data.has(key) ? (structuredClone(data.get(key)) as T) : undefined;
    },
    async set(key, value) {
      data.set(key, structuredClone(value));
    },
    async delete(key) {
      data.delete(key);
    },
    async keys() {
      return [...data.keys()];
    },
  };
}

const opened = new Map<string, Promise<KvStore>>();

/**
 * Ouvre (une seule fois par fichier) un store persistant. Hors Tauri (navigateur, `pnpm dev`),
 * retourne un store en mémoire pour que l'interface reste utilisable.
 */
export function openStore(file: string): Promise<KvStore> {
  let store = opened.get(file);
  if (!store) {
    store = isTauri() ? loadTauriStore(file) : Promise.resolve(createMemoryStore());
    opened.set(file, store);
    // Un échec de chargement ne doit pas rester en cache : un appel ultérieur réessaie.
    store.catch(() => opened.delete(file));
  }
  return store;
}

async function loadTauriStore(file: string): Promise<KvStore> {
  const store = await Store.load(file, { defaults: {}, autoSave: false });
  return {
    get: <T>(key: string) => store.get<T>(key),
    async set(key, value) {
      await store.set(key, value);
      await store.save();
    },
    async delete(key) {
      await store.delete(key);
      await store.save();
    },
    keys: () => store.keys(),
  };
}
