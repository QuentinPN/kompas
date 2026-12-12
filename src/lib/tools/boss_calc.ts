import type { PlayerStats } from '../types';
import type { BossGrade } from './bosses';

// Calculs de la fiche Boss. Tout résultat dont un champ DofusDB manque vaut `null` (« — »).

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);

const plus = (a: number | null, b: number | null): number | null =>
  a === null || b === null ? null : a + b;

const tenth = (v: number | null): number | null => (v === null ? null : Math.floor(v / 10));

/** Tacle du boss = floor(agilité / 10) + `tackleBonus`. */
export const bossTackle = (g: BossGrade): number | null => plus(tenth(g.agility), g.tackleBonus);

/** Fuite du boss = floor(agilité / 10) + `tackleEvade`. */
export const bossFlee = (g: BossGrade): number | null => plus(tenth(g.agility), g.tackleEvade);

/**
 * Esquive PA (ou PM) du boss = floor(sagesse / 10) + `paLostDodge` (ou `mpLostDodge`), au moins 1.
 */
function bossDodge(g: BossGrade, lostDodge: number | null): number | null {
  const dodge = plus(tenth(g.wisdom), lostDodge);
  return dodge === null ? null : Math.max(dodge, 1);
}

/**
 * Chance de quitter le contact du boss = clamp((F + 2) / (2 × (T + 2)), 0, 1), F = fuite du
 * joueur, T = tacle du boss. Un tacle T ≤ −2 ne retient pas : 1.
 */
function fleeChance(fuite: number, tackle: number): number {
  return tackle + 2 <= 0 ? 1 : clamp01((fuite + 2) / (2 * (tackle + 2)));
}

/**
 * Chance de retirer le premier PA (ou PM) d'un boss à PA (ou PM) pleins = clamp(0,5 × R / E, 0, 1),
 * R = retrait du joueur, E = esquive du boss (au moins 1).
 */
const removalChance = (removal: number, dodge: number): number => clamp01((0.5 * removal) / dodge);

export type PlayerOdds = { flee: number | null; removeAp: number | null; removeMp: number | null };

/** Chances du joueur (0 à 1) contre un grade de boss. */
export function playerOdds(g: BossGrade, stats: PlayerStats): PlayerOdds {
  const tackle = bossTackle(g);
  const apDodge = bossDodge(g, g.paLostDodge);
  const mpDodge = bossDodge(g, g.mpLostDodge);
  return {
    flee: tackle === null ? null : fleeChance(stats.fuite, tackle),
    removeAp: apDodge === null ? null : removalChance(stats.retraitPA, apDodge),
    removeMp: mpDodge === null ? null : removalChance(stats.retraitPM, mpDodge),
  };
}

export const ELEMENTS = [
  { id: 'neutral', field: 'reductionNeutral' },
  { id: 'earth', field: 'reductionEarth' },
  { id: 'fire', field: 'reductionFire' },
  { id: 'water', field: 'reductionWater' },
  { id: 'air', field: 'reductionAir' },
] as const satisfies readonly { id: string; field: keyof BossGrade }[];

export type Element = (typeof ELEMENTS)[number]['id'];

/** Éléments de plus faible résistance ; aucun si toutes les résistances connues sont égales. */
export function weakestElements(g: BossGrade): Element[] {
  const known = ELEMENTS.flatMap((e) =>
    g[e.field] === null ? [] : [{ id: e.id, value: g[e.field] as number }],
  );
  const values = known.map((e) => e.value);
  const min = Math.min(...values);
  if (known.length === 0 || min === Math.max(...values)) return [];
  return known.filter((e) => e.value === min).map((e) => e.id);
}
