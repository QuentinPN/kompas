import { openStore, STORE_FILES, type KvStore } from './platform/store';

// Source de données DofusDB (Almanax, outils Boss, Grimoire, Lexique) : coupée, la licence de
// l'API excluant ce projet. Ce drapeau est le seul interrupteur : à `true`, aucune requête ne part
// (voir `dofusdbGet` et `fetchAlmanax`), l'interface affiche `data.unavailable` et le cache local
// des réponses est vidé au démarrage.
export const DOFUSDB_DISABLED = true;

export class DataSourceDisabledError extends Error {
  constructor() {
    super('DofusDB data source is disabled');
    this.name = 'DataSourceDisabledError';
  }
}

/** Supprime les réponses DofusDB déjà mises en cache sur la machine. Sans effet si déjà vide. */
export async function purgeDofusdbCache(store?: Promise<KvStore>): Promise<void> {
  const cache = await (store ?? openStore(STORE_FILES.dofusdb));
  for (const key of await cache.keys()) await cache.delete(key);
}
