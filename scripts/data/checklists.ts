import { text, type TextRef } from './i18n.ts';
import { byId, list, num, nums, str, sub, type Raw } from './unity.ts';

// Listes de l'outil « Tour du Monde » (`checklists.json`) : donjons des quêtes du Tour du Monde
// (Metag Robill, Emma Tompouce), âmes de la quête du Dofus Émeraude et, si la liste établie à la
// main existe (`curated/ocre.json`), captures du Dofus Ocre.

/** Quêtes d'où viennent les listes, dans l'ordre du jeu. */
export type TourQuests = {
  /** Metag Robill : chaque combat de donjon est une ligne. */
  metag: readonly number[];
  /** Emma Tompouce : une ligne (un donjon) par quête. */
  emma: readonly number[];
  /** Quête sans objectif de combat → carte dont la sous-zone désigne le donjon. */
  mapExceptions: Readonly<Record<number, number>>;
  /** Quête du Dofus Émeraude : une âme de boss à rapporter par objectif. */
  emeraude: number;
  /** Boss attendus, dans l'ordre des objectifs. */
  emeraudeBosses: readonly number[];
};

export const TOUR_QUESTS: TourQuests = {
  metag: [2005, 2006, 153, 154, 155, 156, 157],
  emma: [
    896, 897, 898, 899, 904, 905, 906, 907, 908, 909, 910, 911, 912, 913, 914, 915, 916, 917, 918,
    1431, 1432, 2003, 2504, 2505, 2506, 2507, 2508, 2509, 2510,
  ],
  // « Entre quatre blops » (2505) n'a pas d'objectif de combat : la quête demande d'atteindre
  // cette carte du Clos des Blops.
  mapExceptions: { 2505: 166989826 },
  // « Le voleur d'âmes » : Draegnerys, Boostache, Kanniboul Ebil, Nelween, Wa Wobot.
  emeraude: 1465,
  emeraudeBosses: [5823, 2975, 2960, 3100, 3460],
};

export const EXPECTED_COUNTS = { metag: 27, emma: 29, emeraude: 5 } as const;

const FIGHT_MONSTER = 6;
const FIGHT_MONSTERS_ON_MAP = 16;
const BRING_SOUL = 12;

/** Pierres d'âme vides, de la plus petite à la plus grande : capacité = niveau maximal capturé. */
export const SOUL_STONES = [
  { itemId: 9687, capacity: 50 },
  { itemId: 9688, capacity: 100 },
  { itemId: 9689, capacity: 150 },
  { itemId: 9690, capacity: 190 },
] as const;

/**
 * Mondes dont les coordonnées `[x,y]` sont celles de la carte du monde (Monde des Douze, Incarnam…).
 * Ailleurs (`-1`, instances, dimensions), les coordonnées ne valent rien pour `/travel`.
 */
export const RELIABLE_WORLDS = new Set([1, 3, 4, 5, 8, 9, 32, 33]);

/**
 * Plus petite pierre d'âme qui capture un monstre de ce niveau. Au-delà de 190 (Kralamoure Géant,
 * Merkator, Dramak), la plus grande : il n'en existe pas d'autre.
 */
export function soulStone(level: number) {
  return SOUL_STONES.find((s) => s.capacity >= level) ?? SOUL_STONES[3];
}

/** Position d'une carte, `null` hors des mondes fiables (instance). */
export function mapPosition(map: Raw | undefined): { x: number; y: number } | null {
  if (!map || !RELIABLE_WORLDS.has(num(map.worldMap))) return null;
  return { x: num(map.posX), y: num(map.posY) };
}

export type Curated = {
  source: string;
  groups: { id: string; name: string; steps: CuratedStep[] }[];
  noCapture: { dungeonId: number; label: string }[];
};
type CuratedStep = { key: string; label: string; monsterIds: number[]; dungeonId: number | null };

export type ChecklistInput = {
  quests: readonly Raw[];
  questSteps: readonly Raw[];
  objectives: readonly Raw[];
  dungeons: readonly Raw[];
  monsters: readonly Raw[];
  maps: readonly Raw[];
  subareas: readonly Raw[];
  /** Les quatre pierres d'âme (`items.json`), pour leur nom. */
  items: readonly Raw[];
  ocre: Curated | null;
};

type Stone = { itemId: number; capacity: number; n: TextRef | null };
type Place = {
  dungeonId: number | null;
  n: TextRef | null;
  minLevel: number | null;
  pos: { x: number; y: number } | null;
};
export type ChecklistItem = Place & {
  key: string;
  /** Monstres à vaincre ou capturer (ids du jeu), pour la synchronisation avec les guides. */
  monsterIds: number[];
  questId: number | null;
  label?: string;
  /** Boss dont l'âme est à rapporter (Émeraude). */
  boss?: TextRef | null;
  bossLevel: number;
  stone: Stone;
};
export type Checklist = {
  id: 'metag' | 'emma' | 'emeraude' | 'ocre';
  items: ChecklistItem[];
  groups?: { id: string; name: string; keys: string[] }[];
  source?: string;
  noCapture?: { dungeonId: number; label: string; n: TextRef | null }[];
};

export function buildChecklists(
  input: ChecklistInput,
  tour: TourQuests = TOUR_QUESTS,
): { lists: Checklist[] } {
  const quests = byId(input.quests);
  const questSteps = byId(input.questSteps);
  const objectives = byId(input.objectives);
  const dungeons = byId(input.dungeons);
  const monsters = byId(input.monsters);
  const maps = byId(input.maps);
  const subareas = byId(input.subareas);
  const items = byId(input.items);

  const bossDungeons = new Map<number, number[]>();
  for (const d of input.dungeons) {
    for (const boss of nums(d.bosses)) {
      bossDungeons.set(boss, [...(bossDungeons.get(boss) ?? []), num(d.id)]);
    }
  }
  const dungeonOfBoss = (boss: number): number => {
    const found = bossDungeons.get(boss) ?? [];
    if (found.length !== 1)
      throw new Error(`Boss ${boss}: ${found.length} dungeons (${found.join(',')})`);
    return found[0] as number;
  };

  /** Objectifs d'une quête, étape par étape, dans l'ordre du jeu. */
  const questObjectives = (questId: number): Raw[] => {
    const quest = quests.get(questId);
    if (!quest) throw new Error(`Quest ${questId} missing`);
    return nums(quest.stepIds).flatMap((stepId) =>
      nums(questSteps.get(stepId)?.objectiveIds).flatMap((id) => {
        const o = objectives.get(id);
        return o ? [o] : [];
      }),
    );
  };

  /** Donjons des combats « en donjon » d'une quête, dans l'ordre, chacun avec ses boss. */
  const fights = (questId: number) => {
    const found = new Map<number, number[]>();
    for (const o of questObjectives(questId)) {
      const type = num(o.typeId);
      const params = sub(o.parameters);
      if (type !== FIGHT_MONSTER && type !== FIGHT_MONSTERS_ON_MAP) continue;
      if (num(params.dungeonOnly) !== 1) continue;
      const boss = num(params.parameter0);
      const dungeon = dungeonOfBoss(boss);
      const bosses = found.get(dungeon) ?? [];
      if (!bosses.includes(boss)) bosses.push(boss);
      found.set(dungeon, bosses);
    }
    return [...found].map(([dungeonId, bossIds]) => ({ dungeonId, bossIds }));
  };

  const place = (dungeonId: number | null): Place => {
    if (dungeonId === null) return { dungeonId: null, n: null, minLevel: null, pos: null };
    const d = dungeons.get(dungeonId);
    if (!d) throw new Error(`Dungeon ${dungeonId} missing`);
    return {
      dungeonId,
      n: text(d.nameId),
      minLevel: num(d.minLevel),
      pos: mapPosition(maps.get(num(d.exitMapId))),
    };
  };

  const bossLevel = (ids: readonly number[]): number =>
    Math.max(
      0,
      ...ids.map((id) => {
        const m = monsters.get(id);
        if (!m) throw new Error(`Monster ${id} missing`);
        return num(sub(list(m.grades)[0]).level);
      }),
    );

  const item = (
    key: string,
    dungeonId: number | null,
    monsterIds: number[],
    questId: number | null,
  ): ChecklistItem => {
    const level = bossLevel(monsterIds);
    const stone = soulStone(level);
    return {
      key,
      ...place(dungeonId),
      monsterIds,
      questId,
      bossLevel: level,
      stone: { ...stone, n: text(items.get(stone.itemId)?.nameId) },
    };
  };

  const metag = tour.metag.flatMap((questId) =>
    fights(questId).map((f) => item(String(f.dungeonId), f.dungeonId, f.bossIds, questId)),
  );

  const emma = tour.emma.map((questId) => {
    const mapId = tour.mapExceptions[questId];
    if (mapId !== undefined) {
      const subarea = subareas.get(num(maps.get(mapId)?.subAreaId));
      const dungeonId = num(subarea?.dungeonId);
      if (!dungeons.has(dungeonId))
        throw new Error(`Quest ${questId}: map ${mapId} not in a dungeon`);
      return item(String(dungeonId), dungeonId, nums(dungeons.get(dungeonId)?.bosses), questId);
    }
    const found = fights(questId);
    const [only] = found;
    if (found.length !== 1 || !only)
      throw new Error(`Quest ${questId}: ${found.length} dungeons, expected 1`);
    return item(String(only.dungeonId), only.dungeonId, only.bossIds, questId);
  });

  const emeraude = questObjectives(tour.emeraude)
    .filter((o) => num(o.typeId) === BRING_SOUL)
    .map((o) => {
      const boss = num(sub(o.parameters).parameter1);
      return {
        ...item(String(boss), dungeonOfBoss(boss), [boss], tour.emeraude),
        boss: text(monsters.get(boss)?.nameId),
      };
    });
  const bosses = emeraude.flatMap((i) => i.monsterIds);
  if (bosses.join() !== tour.emeraudeBosses.join())
    throw new Error(`Émeraude souls: ${bosses.join(',')}, expected ${tour.emeraudeBosses.join()}`);

  const lists: Checklist[] = [
    { id: 'metag', items: metag },
    { id: 'emma', items: emma },
    { id: 'emeraude', items: emeraude },
  ];
  if (input.ocre) {
    const ocre = input.ocre;
    lists.push({
      id: 'ocre',
      source: ocre.source,
      items: ocre.groups.flatMap((g) =>
        g.steps.map((s) => ({
          ...item(s.key, s.dungeonId, [...s.monsterIds], null),
          label: s.label,
        })),
      ),
      groups: ocre.groups.map((g) => ({ id: g.id, name: g.name, keys: g.steps.map((s) => s.key) })),
      noCapture: ocre.noCapture.map((c) => ({ ...c, n: place(c.dungeonId).n })),
    });
  }
  for (const l of lists) {
    const keys = l.items.map((i) => i.key);
    if (new Set(keys).size !== keys.length) throw new Error(`Checklist ${l.id}: duplicate keys`);
  }
  return { lists };
}

/** Lève une erreur si une liste n'a pas le nombre de lignes attendu (données du jeu changées). */
export function assertCounts(lists: readonly Checklist[]): void {
  for (const [id, expected] of Object.entries(EXPECTED_COUNTS)) {
    const got = lists.find((l) => l.id === id)?.items.length ?? 0;
    if (got !== expected) throw new Error(`Checklist ${id}: ${got} items, expected ${expected}`);
  }
}

const isRecord = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const isIntArray = (v: unknown): v is number[] =>
  Array.isArray(v) && v.every((n) => Number.isInteger(n));

/** `curated/ocre.json` validé ; lève une erreur sur une forme inattendue. */
export function parseCurated(raw: unknown): Curated {
  const fail = (what: string): never => {
    throw new Error(`curated/ocre.json: invalid ${what}`);
  };
  if (!isRecord(raw) || !Array.isArray(raw.groups) || !Array.isArray(raw.noCapture)) fail('root');
  const root = raw as Raw;
  return {
    source: str(root.source),
    groups: (root.groups as unknown[]).map((g) => {
      if (!isRecord(g) || typeof g.id !== 'string' || typeof g.name !== 'string') fail('group');
      const group = g as Raw;
      if (!Array.isArray(group.steps)) fail(`group ${String(group.id)}`);
      return {
        id: group.id as string,
        name: group.name as string,
        steps: (group.steps as unknown[]).map((s) => {
          if (
            !isRecord(s) ||
            typeof s.key !== 'string' ||
            typeof s.label !== 'string' ||
            !isIntArray(s.monsterIds) ||
            !(s.dungeonId === null || Number.isInteger(s.dungeonId))
          )
            fail(`step in ${String(group.id)}`);
          const step = s as Raw;
          return {
            key: step.key as string,
            label: step.label as string,
            monsterIds: step.monsterIds as number[],
            dungeonId: step.dungeonId as number | null,
          };
        }),
      };
    }),
    noCapture: (root.noCapture as unknown[]).map((c) => {
      if (!isRecord(c) || !Number.isInteger(c.dungeonId) || typeof c.label !== 'string')
        fail('noCapture');
      const entry = c as Raw;
      return { dungeonId: entry.dungeonId as number, label: entry.label as string };
    }),
  };
}
