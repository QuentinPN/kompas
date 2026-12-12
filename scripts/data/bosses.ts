import { monsterFlags } from './flags.ts';
import { text } from './i18n.ts';
import { byId, groupBy, list, num, nums, sub, type Raw } from './unity.ts';

/** Super-race des archimonstres (« Créatures Archimonstres »). */
export const ARCHMONSTER_SUPER_RACE = 20;

export const GRADE_FIELDS = [
  'level',
  'lifePoints',
  'actionPoints',
  'movementPoints',
  'agility',
  'wisdom',
  'tackleBonus',
  'tackleEvade',
  'paLostDodge',
  'mpLostDodge',
  // Résistances en % par élément.
  'reductionNeutral',
  'reductionEarth',
  'reductionFire',
  'reductionWater',
  'reductionAir',
] as const;

export type BossKind = 'boss' | 'archmonster' | 'other';

export type BossInput = {
  monsters: readonly Raw[];
  races: readonly Raw[];
  dungeons: readonly Raw[];
  /** Monstres qui ont un mémo (clés de `boss_memos.json`). */
  memoIds: readonly number[];
};

/**
 * Nature d'un monstre retenu : boss d'un donjon (`bosses[]`) ou marqué `isBoss` (boss de monde
 * sans donjon : Jorbak, Gigalodon…), archimonstre (super-race 20), sinon `other` (monstre à mémo).
 */
export function bossKind(
  monsterId: number,
  dungeonBosses: ReadonlySet<number>,
  superRace: number,
  isBoss: boolean,
): BossKind {
  if (dungeonBosses.has(monsterId) || isBoss) return 'boss';
  if (superRace === ARCHMONSTER_SUPER_RACE) return 'archmonster';
  return 'other';
}

export function buildBosses({ monsters, races, dungeons, memoIds }: BossInput) {
  const superRaceOf = new Map(races.map((r) => [num(r.id), num(r.superRaceId)]));
  const dungeonsOf = groupBy(
    dungeons.flatMap((d) => nums(d.bosses).map((boss) => ({ boss, dungeon: num(d.id) }))),
    (x) => x.boss,
  );
  const dungeonBosses = new Set(dungeonsOf.keys());
  const byMonster = byId(monsters);
  const wanted = new Set([...dungeonBosses, ...memoIds]);
  for (const m of monsters) {
    const archmonster = superRaceOf.get(num(m.race)) === ARCHMONSTER_SUPER_RACE;
    if (archmonster || monsterFlags(m.m_flags).isBoss) wanted.add(num(m.id));
  }

  const missing = [...wanted].filter((id) => !byMonster.has(id)).sort((a, b) => a - b);
  const bosses = [...wanted]
    .flatMap((id): Raw[] => {
      const m = byMonster.get(id);
      return m ? [m] : [];
    })
    .map((m) => {
      const id = num(m.id);
      const flags = monsterFlags(m.m_flags);
      const inDungeons = (dungeonsOf.get(id) ?? []).map((x) => x.dungeon).sort((a, b) => a - b);
      const grades = list(m.grades)
        .map(sub)
        .map((g) => ({
          grade: num(g.grade),
          ...Object.fromEntries(GRADE_FIELDS.map((f) => [f, num(g[f])])),
        }))
        .sort((a, b) => a.grade - b.grade);
      return {
        id,
        n: text(m.nameId),
        kind: bossKind(id, dungeonBosses, superRaceOf.get(num(m.race)) ?? 0, flags.isBoss),
        ...flags,
        race: num(m.race),
        gfxId: num(m.gfxId),
        /** Premier donjon dont le monstre est boss, `null` hors donjon (boss de monde…). */
        dungeonId: inDungeons[0] ?? null,
        dungeons: inDungeons,
        grades,
      };
    })
    .sort((a, b) => a.id - b.id);
  return { bosses, missing };
}

/** Monstres marqués `isBoss` qui ne sont boss d'aucun donjon (rapport de contrôle). */
export function flaggedOutsideDungeons(
  monsters: readonly Raw[],
  dungeons: readonly Raw[],
): number[] {
  const dungeonBosses = new Set(dungeons.flatMap((d) => nums(d.bosses)));
  return monsters
    .filter((m) => monsterFlags(m.m_flags).isBoss && !dungeonBosses.has(num(m.id)))
    .map((m) => num(m.id))
    .sort((a, b) => a - b);
}
