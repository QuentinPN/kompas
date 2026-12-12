import { text } from './i18n.ts';
import { byId, num, nums, type Raw } from './unity.ts';

/** Donjons, avec leurs sous-zones (`subarea.dungeonId`) et les zones de celles-ci. */
export function buildDungeons(
  dungeons: readonly Raw[],
  subareas: readonly Raw[],
  areas: readonly Raw[],
) {
  const areaById = byId(areas);
  return [...dungeons]
    .map((d) => {
      const id = num(d.id);
      const subs = subareas
        .filter((s) => num(s.dungeonId) === id)
        .sort((a, b) => num(a.id) - num(b.id));
      const areaIds = [...new Set(subs.map((s) => num(s.areaId)))].sort((a, b) => a - b);
      return {
        id,
        n: text(d.nameId),
        minLevel: num(d.minLevel),
        optimalPlayerLevel: num(d.optimalPlayerLevel),
        difficulty: num(d.difficulty),
        bosses: nums(d.bosses),
        subareas: subs.map((s) => ({ id: num(s.id), n: text(s.nameId), areaId: num(s.areaId) })),
        areas: areaIds.map((a) => ({ id: a, n: text(areaById.get(a)?.nameId) })),
      };
    })
    .sort((a, b) => a.id - b.id);
}
