import { describe, expect, it, vi } from 'vitest';
import { createMemoryStore } from '../platform/store';
import { filterPairs, loadClassSpells, searchSpells, type Spell, type SpellPair } from './grimoire';

// Ces tests exercent le client DofusDB avec un transport simulé : la source est réactivée ici.
vi.mock('../data_source', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../data_source')>()),
  DOFUSDB_DISABLED: false,
}));

// Réponses DofusDB réduites aux champs lus, formes relevées sur l'API.
const effect = (effectId: number, diceNum: number, diceSide = 0, value = 0, visible = true) => ({
  effectId,
  diceNum,
  diceSide,
  value,
  duration: 0,
  visibleInTooltip: visible,
});

const API: Record<string, Record<string, unknown>[]> = {
  'spell-variants': [
    {
      id: 20,
      spellIds: [13, 14],
      spells: [
        { id: 14, name: { fr: 'Engourdissement' }, order: 30, spellLevels: [140] },
        { id: 13, name: { fr: 'Ralentissement' }, order: 11, spellLevels: [130, 131] },
      ],
    },
    {
      id: 10,
      spellIds: [11],
      spells: [{ id: 11, name: { fr: 'Aiguille' }, order: 2, spellLevels: [110] }],
    },
  ],
  'spell-levels': [
    { id: 130, grade: 1, apCost: 4, effects: [] },
    {
      id: 131,
      grade: 2,
      minPlayerLevel: 100,
      apCost: 2,
      minRange: 1,
      range: 6,
      criticalHitProbability: 5,
      effects: [
        effect(96, 15, 17),
        effect(96, 15, 17),
        effect(950, 0, 0, 7202),
        effect(1160, 24524, 1),
        effect(1079, 9, 0, 0, false),
      ],
      criticalEffect: [effect(96, 18, 20), effect(950, 0, 0, 7202)],
    },
    {
      id: 140,
      grade: 1,
      apCost: 3,
      criticalHitProbability: 0,
      effects: [effect(1079, 1)],
      criticalEffect: [effect(1079, 2)],
    },
    {
      id: 110,
      grade: 1,
      apCost: 3,
      criticalHitProbability: 5,
      effects: [effect(1079, 1)],
      criticalEffect: [effect(1079, 1)],
    },
  ],
  effects: [
    { id: 96, description: { fr: '#1{{~1~2 à }}#2 dommages Eau' }, elementId: 3, category: 2 },
    { id: 950, description: { fr: 'État #3' }, elementId: -1, category: 0 },
    { id: 1160, description: { fr: '#1' }, elementId: -1, category: 0 },
    { id: 1079, description: { fr: '-#1{{~1~2 à -}}#2 PA' }, elementId: -1, category: 0 },
  ],
  'spell-states': [{ id: 7202, name: { fr: 'Aiguille' } }],
  monsters: [],
};

/** Comme l'API : chaque chemin sert sa liste, filtrée par `id[$in]` s'il est donné. */
const fakeApi = (api: Record<string, Record<string, unknown>[]>) => async (url: string) => {
  const { pathname, searchParams } = new URL(url);
  const wanted = searchParams.getAll('id[$in][]').map(Number);
  const rows = (api[pathname.slice(1)] ?? []).filter(
    (row) => wanted.length === 0 || wanted.includes(row.id as number),
  );
  return { total: rows.length, data: rows };
};

const load = (api = API, breedId = 5) =>
  loadClassSpells(breedId, {
    getJson: fakeApi(api),
    store: Promise.resolve(createMemoryStore()),
  });

describe('loadClassSpells', () => {
  it('pairs each spell with its variant in game order, at the highest rank', async () => {
    const pairs = await load();
    expect(pairs.map((p) => p.spells.map((s) => s.name))).toEqual([
      ['Aiguille'],
      ['Ralentissement', 'Engourdissement'],
    ]);
    expect(pairs[1]?.spells[0]?.level).toMatchObject({ grade: 2, apCost: 2, minRange: 1 });
  });

  it('renders visible effects once each and names referenced states', async () => {
    const level = (await load())[1]?.spells[0]?.level;
    expect(level?.effects).toEqual([
      { text: '15 à 17 dommages Eau', element: 'water', duration: 0 },
      { text: 'État Aiguille', element: null, duration: 0 },
    ]);
    expect(level?.critical.map((l) => l.text)).toEqual(['18 à 20 dommages Eau', 'État Aiguille']);
  });

  it('leaves critical effects empty when the spell cannot crit or they match the normal ones', async () => {
    const [aiguille, pair] = await load();
    expect(aiguille?.spells[0]?.level?.critical).toEqual([]);
    expect(pair?.spells[1]?.level?.critical).toEqual([]);
  });
});

// Écume lance Vapeur, qui lance Brume (et relance Écume : boucle) ; Brume lance Bruine (3e niveau).
const CAST = 1160;
const CASTS_API: Record<string, Record<string, unknown>[]> = {
  'spell-variants': [
    {
      id: 1,
      spellIds: [1],
      spells: [{ id: 1, name: { fr: 'Écume' }, order: 1, spellLevels: [10] }],
    },
  ],
  spells: [
    { id: 1, name: { fr: 'Écume' }, spellLevels: [10] },
    { id: 500, name: { fr: 'Vapeur' }, spellLevels: [49, 50] },
    { id: 501, name: { fr: 'Brume' }, spellLevels: [51] },
    { id: 502, name: { fr: 'Bruine' }, spellLevels: [52] },
  ],
  'spell-levels': [
    { id: 10, grade: 1, effects: [effect(96, 10, 12), effect(CAST, 500, 2)] },
    { id: 49, grade: 1, effects: [effect(1079, 9)] },
    { id: 50, grade: 2, effects: [effect(97, 5), effect(CAST, 501, 1), effect(CAST, 1, 1)] },
    { id: 51, grade: 1, effects: [effect(1079, 1), effect(CAST, 502, 1)] },
    { id: 52, grade: 1, effects: [effect(1079, 2)] },
  ],
  effects: [
    { id: 96, description: { fr: '#1{{~1~2 à }}#2 dommages Eau' }, elementId: 3, category: 2 },
    { id: 97, description: { fr: '#1{{~1~2 à }}#2 dommages Feu' }, elementId: 2, category: 2 },
    { id: CAST, description: { fr: '#1' }, elementId: -1, category: 0 },
    { id: 1079, description: { fr: '-#1{{~1~2 à -}}#2 PA' }, elementId: -1, category: 0 },
  ],
};

describe('loadClassSpells casts', () => {
  const ecume = async () => (await load(CASTS_API, 15))[0]?.spells[0];

  it('shows the cast spell under its name at the cast rank, its damage counting for the filter', async () => {
    const spell = await ecume();
    expect(spell?.level?.effects.map((l) => l.text)).toEqual(['10 à 12 dommages Eau']);
    expect(spell?.level?.casts[0]).toMatchObject({
      name: 'Vapeur',
      effects: [{ text: '5 dommages Feu', element: 'fire', duration: 0 }],
    });
    expect(filterPairs([{ id: 1, spells: [spell as Spell] }], 'fire')).toHaveLength(1);
  });

  it('follows casts two levels deep, no further', async () => {
    const vapeur = (await ecume())?.level?.casts[0];
    expect(vapeur?.casts.map((c) => c.name)).toEqual(['Brume']);
    expect(vapeur?.casts[0]?.casts).toEqual([]);
  });

  it('does not cast again a spell that is already being shown', async () => {
    const vapeur = (await ecume())?.level?.casts[0];
    expect(vapeur?.casts.map((c) => c.name)).not.toContain('Écume');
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
