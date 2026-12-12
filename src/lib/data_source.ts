import { openStore, STORE_FILES, type KvStore } from './platform/store';

// Kompas ne lit plus DofusDB : les données du jeu viennent du jeu de données de Kompas (voir
// game_data/). Les réponses DofusDB mises en cache par les anciennes versions sont supprimées au
// démarrage de la fenêtre principale.

/** Supprime les réponses DofusDB déjà mises en cache sur la machine. Sans effet si déjà vide. */
export async function purgeDofusdbCache(store?: Promise<KvStore>): Promise<void> {
  const cache = await (store ?? openStore(STORE_FILES.dofusdb));
  for (const key of await cache.keys()) await cache.delete(key);
}
