// @vitest-environment node
import { expect, it } from 'vitest';
import { buildChecklists, mapPosition, soulStone } from './checklists.ts';

const fight = (id: number, typeId: number, boss: number, dungeonOnly = 1) => ({
  id,
  typeId,
  parameters: { parameter0: boss, dungeonOnly },
});
const monster = (id: number) => ({ id, grades: { Array: [{ level: 10 }] } });
const dungeon = (id: number, bosses: number[]) => ({ id, nameId: id, bosses: { Array: bosses } });

it('walks quest steps in game order and keeps one row per dungeon fight', () => {
  const { lists } = buildChecklists(
    {
      quests: [
        // Steps listed out of id order, as in the game data (quest 157: 298, 306, 307, 299…).
        { id: 10, stepIds: { Array: [20, 11] } },
        { id: 60, stepIds: { Array: [] } },
      ],
      questSteps: [
        { id: 11, objectiveIds: { Array: [110, 111, 112] } },
        { id: 20, objectiveIds: { Array: [200] } },
      ],
      objectives: [
        fight(200, 6, 2),
        // A fight anywhere (not dungeon only) is no dungeon row.
        fight(110, 6, 3, 0),
        fight(111, 16, 4),
        // A second boss of the same dungeon joins its row.
        fight(112, 6, 5),
      ],
      dungeons: [dungeon(20, [2]), dungeon(30, [3]), dungeon(40, [4, 5])],
      monsters: [2, 3, 4, 5].map(monster),
      maps: [],
      subareas: [],
      items: [],
      ocre: null,
    },
    { metag: [10], emma: [], mapExceptions: {}, emeraude: 60, emeraudeBosses: [] },
  );
  const metag = lists.find((l) => l.id === 'metag');
  expect(metag?.items.map((i) => [i.dungeonId, i.monsterIds])).toEqual([
    [20, [2]],
    [40, [4, 5]],
  ]);
});

it('picks the smallest soul stone that holds the boss level, the largest above 190', () => {
  expect([1, 50, 51, 150, 190, 191].map((level) => soulStone(level).itemId)).toEqual([
    9687, 9687, 9688, 9689, 9690, 9690,
  ]);
});

it('gives coordinates on reliable worlds only', () => {
  expect(mapPosition({ posX: 2, posY: -34, worldMap: 1 })).toEqual({ x: 2, y: -34 });
  expect(mapPosition({ posX: 7, posY: -24, worldMap: -1 })).toBeNull();
  expect(mapPosition(undefined)).toBeNull();
});
