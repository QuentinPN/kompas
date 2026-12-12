import { describe, expect, it } from 'vitest';
import { filterBosses, parseMemos, toBosses, type Boss, type BossKind } from './bosses';

describe('toBosses', () => {
  it('keeps a missing stat as unknown, sorts by name and drops monsters without a French name', () => {
    const bosses = toBosses({
      bosses: [
        {
          id: 2,
          n: { fr: 'Wa Wabbit' },
          kind: 'boss',
          img: 'monsters/2.png',
          grades: [{ grade: 1, level: 50 }],
        },
        { id: 3, n: { fr: '', en: 'No French' }, kind: 'boss', grades: [{ grade: 1, level: 1 }] },
        {
          id: 1,
          n: { fr: 'Bouftou Royal' },
          kind: 'boss',
          img: null,
          grades: [{ grade: 1, level: 20, agility: 80 }],
        },
      ],
    });
    expect(bosses.map((b) => b.name)).toEqual(['Bouftou Royal', 'Wa Wabbit']);
    expect(bosses[0]?.grades[0]).toMatchObject({ level: 20, agility: 80, wisdom: null });
    expect(bosses[1]?.img).toBe('monsters/2.png');
  });
});

describe('filterBosses', () => {
  const monster = (id: number, name: string, kind: BossKind): Boss => ({
    id,
    name,
    kind,
    img: null,
    grades: [],
  });
  const list = [
    monster(1, 'Bouftou Royal', 'boss'),
    monster(2, 'Bouftoléon le Sanguinaire', 'archmonster'),
    monster(3, 'Padgref', 'other'),
    monster(4, 'Kardorim', 'boss'),
  ];

  it.each([
    [null, '', [1, 2, 3, 4]],
    ['boss', '', [1, 4]],
    ['archmonster', '', [2]],
    ['other', '', [3]],
    ['boss', 'BOUFT', [1]],
    ['archmonster', 'bouftoleon', [2]],
    ['other', 'bouftou', []],
  ] as const)('keeps kind %s matching %j', (kind, query, ids) => {
    expect(filterBosses(list, query, kind).map((b) => b.id)).toEqual(ids);
  });
});

describe('parseMemos', () => {
  it('keeps well-formed memos without blank lines and skips malformed or empty entries', () => {
    const memos = parseMemos({
      source: 'test',
      memos: {
        '58': { name: 'Gelée', tap: ['Frapper en eau', '  '], warn: [], forbid: ['Le pousser'] },
        '59': { name: 'Ancien format', memo: 'Texte libre' },
        '60': { name: 'Liste invalide', tap: [3], warn: [], forbid: [] },
        '61': { name: 'Vide', tap: [], warn: [' '], forbid: [] },
        abc: { name: 'Id invalide', tap: ['x'], warn: [], forbid: [] },
      },
    });
    expect([...memos.keys()]).toEqual([58]);
    expect(memos.get(58)).toEqual({ tap: ['Frapper en eau'], warn: [], forbid: ['Le pousser'] });
  });
});
