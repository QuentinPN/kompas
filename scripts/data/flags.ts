import { bit } from './unity.ts';

// Booléens empaquetés dans `m_flags`. Seuls les bits vérifiés sur les données sont décodés ; le
// champ brut est conservé dans la sortie pour les autres.

/**
 * Monstre (`MonsterData.m_flags`), vérifié sur 3.8.4.8 :
 * - bit 2 `isBoss` : posé sur les 146 boss de `dungeons.json` (`bosses[]`), et 65 autres monstres ;
 * - bit 3 `isMiniBoss` : posé exactement sur les 306 monstres de la super-race 20 (archimonstres).
 */
export function monsterFlags(flags: unknown): { isBoss: boolean; isMiniBoss: boolean } {
  return { isBoss: bit(flags, 2), isMiniBoss: bit(flags, 3) };
}

/**
 * Rang de sort (`SpellLevelData.m_flags`), dans l'ordre des booléens de `SpellLevel` de Dofus 2,
 * recoupé sur des sorts connus (Attirance : en ligne et ligne de vue ; Bond : case libre sans ligne
 * de vue ; Téléportation : case occupée sans ligne de vue ; flèches du Crâ : portée modifiable ;
 * Esprit Félin, Cabriole… : diagonale) et sur les effets (invocations et téléportations : case
 * libre).
 */
export function spellLevelFlags(flags: unknown) {
  return {
    castInLine: bit(flags, 0),
    castInDiagonal: bit(flags, 1),
    castTestLos: bit(flags, 2),
    needFreeCell: bit(flags, 3),
    needTakenCell: bit(flags, 4),
    rangeCanBeBoosted: bit(flags, 6),
  };
}

/**
 * Instance d'effet (`m_flags`) : bit 0 supposé `visibleInTooltip` (posé sur ~97 % des effets de
 * dommages, ~25 % des effets « lance un sort »), non vérifié sur une infobulle du jeu.
 */
export const effectVisibleInTooltip = (flags: unknown): boolean => bit(flags, 0);
