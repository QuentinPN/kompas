import { gameData, loadGameJson, MissingGameFileError } from '../../lib/game_data/state.svelte';
import { toBosses, type Boss } from '../../lib/tools/bosses';
import { toCompanions, type Companion } from '../../lib/tools/companions';
import { toForgeData, type ForgeData } from '../../lib/tools/forge';
import { parseGrimoire, type Grimoire } from '../../lib/tools/grimoire';
import { toTourLists, type TourList } from '../../lib/tools/world_tour';

// Fichiers du jeu de données lus par les outils, convertis une fois par version des données.

const memo = new Map<string, { revision: number; value: Promise<unknown> }>();

function cached<T>(name: string, map: (raw: unknown) => T): Promise<T> {
  const revision = gameData.revision;
  const hit = memo.get(name);
  if (hit && hit.revision === revision) return hit.value as Promise<T>;
  const value = loadGameJson(name).then(map);
  memo.set(name, { revision, value });
  value.catch(() => {
    if (memo.get(name)?.value === value) memo.delete(name);
  });
  return value;
}

export const loadBosses = (): Promise<Boss[]> => cached('bosses.json', toBosses);
export const loadGrimoire = (): Promise<Grimoire> => cached('grimoire.json', parseGrimoire);
export const loadCompanions = (): Promise<Companion[]> => cached('companions.json', toCompanions);
/** Listes du Tour du Monde ; aucune tant que le jeu de données publié n'a pas `checklists.json`. */
export const loadTourLists = (): Promise<TourList[]> =>
  cached('checklists.json', toTourLists).catch((error: unknown) => {
    if (error instanceof MissingGameFileError) return [];
    throw error;
  });
/** Objets et runes de la Forgemagie ; `null` tant que le jeu de données publié n'a pas `forge.json`. */
export const loadForge = (): Promise<ForgeData | null> =>
  cached('forge.json', toForgeData).catch((error: unknown) => {
    if (error instanceof MissingGameFileError) return null;
    throw error;
  });
