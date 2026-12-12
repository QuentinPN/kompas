// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildForge } from './forge.ts';
import { parseDumpKeepingRids, recordsByRid } from './unity.ts';

it('joins references by rid even past 2^53, where JSON.parse would merge them', () => {
  // 9007199254740993 and 9007199254740992 are the same number once parsed as a double.
  const dump = parseDumpKeepingRids(
    '{"references":{"RefIds":[' +
      '{"rid":9007199254740993,"type":{"class":"EffectInstanceDice"},"data":{"actionId":1}},' +
      '{"rid":9007199254740992,"type":{"class":"EffectInstanceDice"},"data":{"actionId":2}}]}}',
  );
  const byRid = recordsByRid(dump, ['EffectInstanceDice']);
  expect(byRid.get('9007199254740993')?.actionId).toBe(1);
  expect(byRid.get('9007199254740992')?.actionId).toBe(2);
});

describe('buildForge', () => {
  const effects = [
    { id: 118, characteristic: 10, characteristicOperator: '+', descriptionId: 1 },
    { id: 157, characteristic: 10, characteristicOperator: '-', descriptionId: 2 },
    { id: 125, characteristic: 11, characteristicOperator: '+', descriptionId: 3 },
    // Weapon damage: no characteristic of the model.
    { id: 96, characteristic: 0, characteristicOperator: '', descriptionId: 4 },
  ];
  const table = [
    { key: 'force', c: [10], runes: [1, 3, 10] },
    { key: 'vitalite', c: [11], runes: [5, 15, 50] },
  ];
  const item = (id: number, typeId: number, rids: string[]) => ({
    id,
    typeId,
    nameId: id,
    level: 50,
    iconId: 7,
    possibleEffects: { Array: rids.map((rid) => ({ rid })) },
  });
  const instances = new Map([
    ['1', { actionId: 118, diceNum: 7, diceSide: 10 }],
    ['2', { actionId: 157, diceNum: 20, diceSide: 0 }],
    ['3', { actionId: 96, diceNum: 5, diceSide: 9 }],
    ['10', { actionId: 118, diceNum: 10, diceSide: 0 }],
    ['11', { actionId: 118, diceNum: 1, diceSide: 0 }],
    ['12', { actionId: 118, diceNum: 3, diceSide: 0 }],
    ['13', { actionId: 125, diceNum: 5, diceSide: 0 }],
  ]);

  it('keeps forgeable items with their model lines, a malus as a negative range', () => {
    const { file } = buildForge({
      items: [
        item(1, 17, ['1', '2', '3']), // cloak
        item(2, 23, ['1']), // Dofus: not forgeable
        item(3, 6, ['3']), // sword with damage lines only
      ],
      instances,
      effects,
      table,
    });
    expect(file.items.map((i) => [i.id, i.lines])).toEqual([
      [
        1,
        [
          [10, 7, 10],
          [10, -20, -20],
        ],
      ],
    ]);
  });

  it('sizes runes by their bonus rank and reports bonuses the model table does not expect', () => {
    const { file, mismatches } = buildForge({
      items: [
        item(100, 78, ['10']), // Ra Fo
        item(101, 78, ['11']), // Fo
        item(102, 78, ['12']), // Pa Fo
        item(103, 78, ['13']), // Vi only, where the table expects 5/15/50
      ],
      instances,
      effects,
      table,
    });
    expect(file.runes.filter((r) => r.c === 10).map((r) => [r.id, r.bonus, r.size])).toEqual([
      [101, 1, 'ba'],
      [102, 3, 'pa'],
      [100, 10, 'ra'],
    ]);
    expect(mismatches).toEqual([{ key: 'vitalite', c: 11, game: [5], table: [5, 15, 50] }]);
  });
});
