import { describe, expect, it } from 'vitest';
import {
  classSpells,
  filterPairs,
  parseGrimoire,
  searchSpells,
  type Spell,
  type SpellPair,
} from './grimoire';

// `grimoire.json` réduit aux champs lus (forme de scripts/data/grimoire.ts).
const effect = (effectId: number, diceNum: number, diceSide = 0, value = 0, visible = true) => ({
  effectId,
  diceNum,
  diceSide,
  value,
  duration: 0,
  visibleInTooltip: visible,
});

const level = (grade: number, fields: Record<string, unknown>) => ({
  grade,
  effects: [],
  criticalEffects: [],
  ...fields,
});

const fr = (text: string) => ({ fr: text });

const DATA = {
  breeds: [
    {
      id: 5,
      n: fr('Xélor'),
      heads: { male: 'heads/50.png', female: 'heads/51.png' },
      variants: [
        { id: 10, spells: [11] },
        { id: 20, spells: [13, 14] },
      ],
    },
  ],
  spells: [
    {
      id: 13,
      n: fr('Ralentissement'),
      img: 'spells/13.png',
      levels: [
        level(1, { apCost: 4 }),
        level(2, {
          minPlayerLevel: 100,
          apCost: 2,
          minRange: 1,
          range: 6,
          castInLine: true,
          criticalHitProbability: 5,
          effects: [
            effect(96, 15, 17),
            effect(96, 15, 17),
            effect(950, 0, 0, 7202),
            effect(1079, 9, 0, 0, false),
          ],
          criticalEffects: [effect(96, 18, 20), effect(950, 0, 0, 7202)],
        }),
      ],
    },
    {
      id: 14,
      n: fr('Engourdissement'),
      levels: [
        level(1, {
          apCost: 3,
          criticalHitProbability: 0,
          effects: [effect(1079, 1)],
          criticalEffects: [effect(1079, 2)],
        }),
      ],
    },
    {
      id: 11,
      n: fr('Aiguille'),
      levels: [
        level(1, {
          apCost: 3,
          criticalHitProbability: 5,
          effects: [effect(1079, 1)],
          criticalEffects: [effect(1079, 1)],
        }),
      ],
    },
  ],
  effects: [
    { id: 96, d: fr('#1{{~1~2 à }}#2 dommages Eau'), elementId: 3, category: 2 },
    { id: 950, d: fr('État #3'), elementId: -1, category: 0 },
    { id: 1079, d: fr('-#1{{~1~2 à -}}#2 PA'), elementId: -1, category: 0 },
  ],
  states: [{ id: 7202, n: fr('Aiguille') }],
  spellNames: [],
  monsters: [],
};

const load = (data: unknown = DATA, breedId = 5) => classSpells(parseGrimoire(data), breedId);

describe('classSpells', () => {
  it('pairs each spell with its variant in game order, at the highest rank', () => {
    const pairs = load();
    expect(pairs.map((p) => p.spells.map((s) => s.name))).toEqual([
      ['Aiguille'],
      ['Ralentissement', 'Engourdissement'],
    ]);
    expect(pairs[1]?.spells[0]?.level).toMatchObject({
      grade: 2,
      apCost: 2,
      minRange: 1,
      castInLine: true,
      castInDiagonal: false,
    });
  });

  it('renders visible effects once each and names referenced states', () => {
    const level = load()[1]?.spells[0]?.level;
    expect(level?.effects).toEqual([
      { text: '15 à 17 dommages Eau', element: 'water', duration: 0 },
      { text: 'État Aiguille', element: null, duration: 0 },
    ]);
    expect(level?.critical.map((l) => l.text)).toEqual(['18 à 20 dommages Eau', 'État Aiguille']);
  });

  it('leaves critical effects empty when the spell cannot crit or they match the normal ones', () => {
    const [aiguille, pair] = load();
    expect(aiguille?.spells[0]?.level?.critical).toEqual([]);
    expect(pair?.spells[1]?.level?.critical).toEqual([]);
  });
});

// Écume lance Vapeur, qui lance Brume (et relance Écume : boucle) ; Brume lance Bruine (3e niveau).
// Écume pose aussi un glyphe (action 401) qui déclenche Bruine.
const CAST = 1160;
const GLYPH = 401;
const CASTS = {
  ...DATA,
  breeds: [{ id: 15, n: fr('Eau'), heads: {}, variants: [{ id: 1, spells: [1] }] }],
  spells: [
    {
      id: 1,
      n: fr('Écume'),
      levels: [level(1, { effects: [effect(96, 10, 12), effect(CAST, 500, 2)] })],
    },
    {
      id: 500,
      n: fr('Vapeur'),
      levels: [
        level(1, { effects: [effect(1079, 9)] }),
        level(2, { effects: [effect(97, 5), effect(CAST, 501, 1), effect(CAST, 1, 1)] }),
      ],
    },
    {
      id: 501,
      n: fr('Brume'),
      levels: [level(1, { effects: [effect(1079, 1), effect(CAST, 502, 1)] })],
    },
    { id: 502, n: fr('Bruine'), levels: [level(1, { effects: [effect(1079, 2)] })] },
  ],
  effects: [
    { id: 96, d: fr('#1{{~1~2 à }}#2 dommages Eau'), elementId: 3, category: 2 },
    { id: 97, d: fr('#1{{~1~2 à }}#2 dommages Feu'), elementId: 2, category: 2 },
    { id: CAST, d: fr('#1'), elementId: -1, category: 0 },
    { id: GLYPH, d: fr('Pose un glyphe'), elementId: -1, category: 0 },
    { id: 1079, d: fr('-#1{{~1~2 à -}}#2 PA'), elementId: -1, category: 0 },
  ],
};

describe('classSpells casts', () => {
  const ecume = (data: unknown = CASTS) => load(data, 15)[0]?.spells[0];

  it('shows the cast spell under its name at the cast rank, its damage counting for the filter', () => {
    const spell = ecume();
    expect(spell?.level?.effects.map((l) => l.text)).toEqual(['10 à 12 dommages Eau']);
    expect(spell?.level?.casts[0]).toMatchObject({
      name: 'Vapeur',
      effects: [{ text: '5 dommages Feu', element: 'fire', duration: 0 }],
    });
    expect(filterPairs([{ id: 1, spells: [spell as Spell] }], 'fire')).toHaveLength(1);
  });

  it('follows casts two levels deep, no further', () => {
    const vapeur = ecume()?.level?.casts[0];
    expect(vapeur?.casts.map((c) => c.name)).toEqual(['Brume']);
    expect(vapeur?.casts[0]?.casts).toEqual([]);
  });

  it('does not cast again a spell that is already being shown', () => {
    const vapeur = ecume()?.level?.casts[0];
    expect(vapeur?.casts.map((c) => c.name)).not.toContain('Écume');
  });

  it('shows the spell triggered by a glyph like a cast spell', () => {
    const withGlyph = {
      ...CASTS,
      spells: CASTS.spells.map((s) =>
        s.id === 1
          ? {
              ...s,
              levels: [
                level(1, {
                  effects: [effect(96, 10, 12), effect(CAST, 500, 2), effect(GLYPH, 502, 1)],
                }),
              ],
            }
          : s,
      ),
    };
    expect(ecume(withGlyph)?.level?.casts.map((c) => c.name)).toEqual(['Vapeur', 'Bruine']);
  });
});

const spell = (id: number, name: string, ...lines: [string, 'fire' | 'water' | null][]): Spell => ({
  id,
  name,
  img: null,
  level: {
    grade: 1,
    minPlayerLevel: 1,
    apCost: 3,
    minRange: 1,
    range: 5,
    rangeBoostable: false,
    lineOfSight: true,
    castInLine: false,
    castInDiagonal: false,
    cooldown: 0,
    perTurn: 0,
    perTarget: 0,
    effects: lines.map(([text, element]) => ({ text, element, duration: 0 })),
    casts: [],
    critical: [],
    criticalCasts: [],
  },
});

const iop: SpellPair[] = [
  { id: 1, spells: [spell(1, 'Pression', ['20 dommages Terre', null]), spell(2, 'Brokle')] },
];
const cra: SpellPair[] = [
  {
    id: 2,
    spells: [
      spell(3, 'Flèche Érosive', ['10 dommages Eau', 'water'], ['-10% Érosion', null]),
      spell(4, 'Flèche Ardente', ['12 dommages Feu', 'fire']),
    ],
  },
];

describe('searchSpells', () => {
  it('finds spells by name or effect text in every class, ignoring accents and case', () => {
    const hits = searchSpells(
      [
        [8, iop],
        [9, cra],
      ],
      'erosi',
      null,
    );
    expect(hits.map((h) => [h.breedId, h.spell.name])).toEqual([[9, 'Flèche Érosive']]);
    const byEffect = searchSpells([[8, iop]], 'TERRE', null);
    expect(byEffect.map((h) => h.spell.name)).toEqual(['Pression']);
  });

  it('keeps only spells dealing damage of the chosen element', () => {
    const hits = searchSpells([[9, cra]], 'flèche', 'fire');
    expect(hits.map((h) => h.spell.name)).toEqual(['Flèche Ardente']);
  });
});

describe('filterPairs', () => {
  it('keeps a pair when either spell deals damage of the element', () => {
    expect(filterPairs([...iop, ...cra], 'water').map((p) => p.id)).toEqual([2]);
  });
});
