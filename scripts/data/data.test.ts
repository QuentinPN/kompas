// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildBosses } from './bosses.ts';
import { parseGradeByLevel } from './companions.ts';
import { buildDungeons } from './dungeons.ts';
import { monsterFlags, spellLevelFlags } from './flags.ts';
import { castClosure, castOf, type SpellRef } from './grimoire.ts';
import { resolveTexts, text } from './i18n.ts';
import { pipelineHash, stableStringify } from './output.ts';
import { records } from './unity.ts';

const ref = (cls: string, data: object) => ({ rid: 1, type: { class: cls }, data });

describe('records', () => {
  it('keeps only the requested Unity classes', () => {
    const dump = {
      references: {
        RefIds: [
          ref('ItemData', { id: 1 }),
          ref('EffectInstanceDice', { id: 2 }),
          ref('WeaponData', { id: 3 }),
        ],
      },
    };
    expect(records(dump, ['ItemData', 'WeaponData']).map((r) => r.id)).toEqual([1, 3]);
  });
});

describe('flags', () => {
  it('reads isBoss from bit 2 and isMiniBoss (archmonster) from bit 3', () => {
    expect(monsterFlags(0b0100)).toEqual({ isBoss: true, isMiniBoss: false });
    expect(monsterFlags(0b1000)).toEqual({ isBoss: false, isMiniBoss: true });
  });

  it('decodes Attirance (in line, line of sight, on an entity, fixed range)', () => {
    // m_flags of Attirance, grade 1, in 3.8.4.8.
    expect(spellLevelFlags(533)).toEqual({
      castInLine: true,
      castInDiagonal: false,
      castTestLos: true,
      needFreeCell: false,
      needTakenCell: true,
      rangeCanBeBoosted: false,
    });
  });
});

describe('buildBosses', () => {
  const monster = (id: number, race: number, m_flags = 0) => ({
    id,
    race,
    m_flags,
    nameId: id,
    gfxId: id,
    grades: { Array: [{ grade: 1, level: 10 }] },
  });

  it('takes bosses from the dungeon lists and the isBoss flag, archmonsters from super-race 20, adds memo monsters', () => {
    const { bosses } = buildBosses({
      monsters: [
        monster(1, 10),
        monster(2, 20),
        monster(3, 10),
        // World boss: flagged isBoss, in no dungeon.
        monster(4, 10, 0b100),
        // Neither boss, archmonster nor memo: left out.
        monster(5, 10),
      ],
      races: [
        { id: 10, superRaceId: 3 },
        { id: 20, superRaceId: 20 },
      ],
      dungeons: [{ id: 7, bosses: { Array: [1] } }],
      memoIds: [3],
    });
    expect(bosses.map((b) => [b.id, b.kind, b.dungeonId])).toEqual([
      [1, 'boss', 7],
      [2, 'archmonster', null],
      [3, 'other', null],
      [4, 'boss', null],
    ]);
  });
});

describe('spells cast by spells', () => {
  it('recognises "#1" templates and trap/glyph placement, not summons', () => {
    const effect = { actionId: 1160, diceNum: 42, diceSide: 3 };
    expect(castOf(effect, '#1')).toEqual({ spellId: 42, grade: 3 });
    expect(castOf({ ...effect, actionId: 400 }, 'Pose un piège')).toEqual({
      spellId: 42,
      grade: 3,
    });
    expect(castOf({ ...effect, actionId: 181 }, 'Invoque : #1')).toBeNull();
  });

  it('follows casts up to depth 2, survives cycles and keeps the shallowest depth', () => {
    const graph: Record<number, number[]> = { 1: [2], 2: [3, 1], 3: [4], 4: [5] };
    const castsOf = (id: number): SpellRef[] =>
      (graph[id] ?? []).map((spellId) => ({ spellId, grade: 1 }));
    expect(castClosure([1], castsOf)).toEqual(
      new Map([
        [1, 0],
        [2, 1],
        [3, 2],
      ]),
    );
  });
});

it('parses companion grade thresholds', () => {
  expect(parseGradeByLevel('2,100;1,30;3,160')).toEqual([
    { grade: 1, level: 30 },
    { grade: 2, level: 100 },
    { grade: 3, level: 160 },
  ]);
});

it('joins dungeons to their subareas and areas through subarea.dungeonId', () => {
  const [linked, orphan] = buildDungeons(
    [
      { id: 1, nameId: 10, bosses: { Array: [147] } },
      { id: 2, nameId: 20, bosses: { Array: [] } },
    ],
    [
      { id: 82, nameId: 30, areaId: 18, dungeonId: 1 },
      { id: 83, nameId: 31, areaId: 18, dungeonId: -1 },
    ],
    [{ id: 18, nameId: 40 }],
  );
  expect(linked?.subareas.map((s) => s.id)).toEqual([82]);
  expect(linked?.areas).toEqual([{ id: 18, n: text(40) }]);
  expect(orphan?.subareas).toEqual([]);
});

it('resolves names in fr/en/es/pt, plus de when asked, with "" for a missing text', () => {
  const texts = new Map([
    ['fr', new Map([[685, 'Féca']])],
    ['en', new Map([[685, 'Feca']])],
    ['de', new Map([[685, 'Fécá']])],
  ] as const);
  // String ids exist in the dumps (`shortNameId: "685"`).
  expect(resolveTexts({ n: text('685') }, texts)).toEqual({
    n: { fr: 'Féca', en: 'Feca', es: '', pt: '' },
  });
  expect(resolveTexts(text(685, true), texts)).toEqual({
    fr: 'Féca',
    en: 'Feca',
    es: '',
    pt: '',
    de: 'Fécá',
  });
  expect(text(0)).toBeNull();
});

it('serialises objects with sorted keys at every depth', () => {
  expect(stableStringify({ b: 1, a: { d: [{ z: 1, y: 2 }], c: 2 } })).toBe(
    stableStringify({ a: { c: 2, d: [{ y: 2, z: 1 }] }, b: 1 }),
  );
});

it('fingerprints pipeline sources and curated lists, not tests', async () => {
  const root = await mkdtemp(join(tmpdir(), 'kompas-pipeline-'));
  const put = async (path: string, text: string) => {
    await mkdir(join(root, path, '..'), { recursive: true });
    await writeFile(join(root, path), text);
  };
  try {
    await put('scripts/data/build.ts', 'a');
    await put('scripts/data/curated/ocre.json', '{}');
    await put('scripts/data/data.test.ts', 't');
    await put('src/lib/tools/boss_memos.json', '{}');
    await put('src/lib/tools/forge_data.json', '{}');
    const base = await pipelineHash(root);
    await put('scripts/data/data.test.ts', 't2');
    expect(await pipelineHash(root)).toBe(base);
    await put('scripts/data/curated/ocre.json', '{"groups":[]}');
    const curated = await pipelineHash(root);
    expect(curated).not.toBe(base);
    await put('scripts/data/build.ts', 'b');
    expect(await pipelineHash(root)).not.toBe(curated);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
