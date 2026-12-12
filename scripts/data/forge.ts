import type { ForgeTableStat, RuneSize } from '../../src/lib/tools/forge_types.ts';
import { text } from './i18n.ts';
import { byId, list, num, str, sub, type Raw } from './unity.ts';

// Forgemagie (`forge.json`) : équipements forgeables avec leurs lignes de caractéristiques, runes
// avec leur caractéristique et leur bonus, libellé de chaque caractéristique. Seules les
// caractéristiques de la table du modèle (src/lib/tools/forge_data.json) sont gardées : ce sont
// celles dont on connaît le poids.

/** Amulette, anneau, ceinture, bottes, chapeau, cape, bouclier, puis les armes. */
const FORGE_ITEM_TYPES: ReadonlySet<number> = new Set([
  1, 9, 10, 11, 16, 17, 82, 2, 3, 4, 5, 6, 7, 8, 19, 22, 271,
]);
const RUNE_TYPE = 78;

/** Ligne d'un objet : caractéristique, jet minimal, jet maximal (négatifs pour un malus). */
export type ForgeLine = [c: number, min: number, max: number];
const SIZES: readonly RuneSize[] = ['ba', 'pa', 'ra'];

export type ForgeInput = {
  /** `ItemData` et `WeaponData`. */
  items: readonly Raw[];
  /** `EffectInstanceDice` par `rid`. */
  instances: ReadonlyMap<string, Raw>;
  /** `EffectData`. */
  effects: readonly Raw[];
  table: readonly Pick<ForgeTableStat, 'key' | 'c' | 'runes'>[];
};

type Signed = { c: number; sign: 1 | -1; lo: number; hi: number; descriptionId: number };

export function buildForge({ items, instances, effects, table }: ForgeInput) {
  const effectById = byId(effects);
  const known = new Set(table.flatMap((s) => s.c));

  const signedEffects = (item: Raw): Signed[] =>
    list(item.possibleEffects).flatMap((ref) => {
      const instance = instances.get(str(sub(ref).rid));
      const effect = instance && effectById.get(num(instance.actionId));
      if (!instance || !effect) return [];
      const c = num(effect.characteristic);
      const op = str(effect.characteristicOperator);
      if (!known.has(c) || (op !== '+' && op !== '-')) return [];
      const a = num(instance.diceNum);
      const b = num(instance.diceSide);
      const hi = Math.max(a, b);
      const lo = b > 0 ? Math.min(a, b) : a;
      if (hi <= 0) return [];
      return [{ c, sign: op === '-' ? -1 : 1, lo, hi, descriptionId: num(effect.descriptionId) }];
    });

  const labels = new Map<number, number>();
  const runeRows: { id: number; nameId: number; c: number; bonus: number }[] = [];
  const unmappedRunes: number[] = [];
  for (const item of items) {
    if (num(item.typeId) !== RUNE_TYPE) continue;
    const effect = signedEffects(item).find((e) => e.sign === 1);
    if (!effect) {
      unmappedRunes.push(num(item.id));
      continue;
    }
    labels.set(effect.c, effect.descriptionId);
    runeRows.push({ id: num(item.id), nameId: num(item.nameId), c: effect.c, bonus: effect.hi });
  }

  // Taille d'une rune : rang de son bonus parmi ceux de sa caractéristique (Ba < Pa < Ra).
  const bonusesOf = new Map<number, number[]>();
  for (const r of runeRows) bonusesOf.set(r.c, [...(bonusesOf.get(r.c) ?? []), r.bonus]);
  for (const [c, bonuses] of bonusesOf)
    bonusesOf.set(
      c,
      [...new Set(bonuses)].sort((x, y) => x - y),
    );
  const runes = runeRows
    .map((r) => ({
      id: r.id,
      n: text(r.nameId),
      c: r.c,
      bonus: r.bonus,
      size: SIZES[Math.min(bonusesOf.get(r.c)?.indexOf(r.bonus) ?? 0, SIZES.length - 1)],
    }))
    .sort((a, b) => a.c - b.c || a.bonus - b.bonus || a.id - b.id);

  const forgeItems = items
    .filter((item) => FORGE_ITEM_TYPES.has(num(item.typeId)) && num(item.nameId) > 0)
    .flatMap((item) => {
      const lines = signedEffects(item).map((e): ForgeLine => {
        if (e.sign === 1 && !labels.has(e.c)) labels.set(e.c, e.descriptionId);
        return e.sign === 1 ? [e.c, e.lo, e.hi] : [e.c, -e.hi, -e.lo];
      });
      if (lines.length === 0) return [];
      return [
        {
          id: num(item.id),
          n: text(item.nameId),
          level: num(item.level),
          icon: num(item.iconId),
          lines,
        },
      ];
    })
    .sort((a, b) => a.id - b.id);

  // Bonus des runes du jeu comparés à ceux de la table d'Assistant Forge.
  const mismatches: { key: string; c: number; game: number[]; table: readonly number[] }[] = [];
  for (const stat of table) {
    for (const c of stat.c) {
      const game = bonusesOf.get(c) ?? [];
      if (game.join(',') !== stat.runes.join(',')) {
        mismatches.push({ key: stat.key, c, game, table: stat.runes });
      }
    }
  }

  const stats = [...labels]
    .map(([c, descriptionId]) => ({ c, n: text(descriptionId) }))
    .sort((a, b) => a.c - b.c);

  return { file: { items: forgeItems, runes, stats }, mismatches, unmappedRunes };
}
