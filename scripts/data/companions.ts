import { text } from './i18n.ts';
import { byId, num, nums, str, type Raw } from './unity.ts';

/** `"1,30;2,100;3,160"` : rang 1 au niveau 30, rang 2 au niveau 100… */
export function parseGradeByLevel(value: string): { grade: number; level: number }[] {
  return value
    .split(';')
    .map((pair) => pair.split(',').map((n) => Number(n.trim())))
    .filter((p): p is [number, number] => p.length === 2 && p.every(Number.isInteger))
    .map(([grade, level]) => ({ grade, level }))
    .sort((a, b) => a.grade - b.grade);
}

/** Compagnons ; `spells` renvoie aux sorts de la table du grimoire. */
export function buildCompanions(
  companions: readonly Raw[],
  companionSpells: readonly Raw[],
  spellLevels: readonly Raw[],
) {
  const spellRows = byId(companionSpells);
  const levels = byId(spellLevels);
  return [...companions]
    .map((c) => ({
      id: num(c.id),
      n: text(c.nameId),
      d: text(c.descriptionId),
      assetId: num(c.assetId),
      startingSpell: (() => {
        const level = levels.get(num(c.startingSpellLevelId));
        return level ? { spellId: num(level.spellId), grade: num(level.grade) } : null;
      })(),
      spells: nums(c.spells).flatMap((rowId) => {
        const row = spellRows.get(rowId);
        return row
          ? [{ spellId: num(row.spellId), gradeByLevel: parseGradeByLevel(str(row.gradeByLevel)) }]
          : [];
      }),
    }))
    .sort((a, b) => a.id - b.id);
}
