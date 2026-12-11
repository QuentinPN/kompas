import { describe, expect, it } from 'vitest';
import {
  guideIdsFromPaths,
  mergeProfiles,
  parseGanymedeConf,
  type ImportedProfile,
  type ImportedProgress,
} from './ganymede_import';
import type { GuideProgress, Profile } from './types';

const NOW = new Date('2026-12-11T10:00:00Z');

describe('parseGanymedeConf', () => {
  it('reads profiles, steps, checked boxes and dates, ignoring other fields', () => {
    const conf = {
      lang: 'fr',
      profileInUse: 'x1',
      profiles: [
        {
          id: 'x1',
          name: '  Iop  ',
          level: 200,
          progresses: [
            {
              id: 42,
              currentStep: 3,
              steps: { '0': { checkboxes: [2, 0] }, '3': { checkboxes: [1] } },
              updatedAt: '2026-11-02T08:30:00+01:00',
              syncPending: false,
            },
          ],
        },
      ],
    };
    expect(parseGanymedeConf(conf)).toEqual([
      {
        name: 'Iop',
        progress: {
          42: {
            currentStep: 3,
            checked: { 0: [0, 2], 3: [1] },
            updatedAt: '2026-11-02T07:30:00.000Z',
          },
        },
      },
    ]);
  });

  it.each([null, 'conf', [], {}, { profiles: 'x' }])('returns no profile for %j', (raw) => {
    expect(parseGanymedeConf(raw)).toEqual([]);
  });

  it('skips profiles without a usable name', () => {
    const conf = { profiles: [null, { id: 'a' }, { name: 3 }, { name: '   ' }, { name: 'Cra' }] };
    expect(parseGanymedeConf(conf).map((p) => p.name)).toEqual(['Cra']);
  });

  it('keeps a profile whose progress list is missing, with no progress', () => {
    expect(parseGanymedeConf({ profiles: [{ name: 'Cra' }] })).toEqual([
      { name: 'Cra', progress: {} },
    ]);
  });

  it('skips progress entries with an unusable guide id or step', () => {
    const progresses = [
      { id: '7', currentStep: 1 },
      { id: 0, currentStep: 1 },
      { id: 1.5, currentStep: 1 },
      { id: 8, currentStep: -1 },
      { id: 9, currentStep: '2' },
      { id: 10 },
      'junk',
      { id: 11, currentStep: 0 },
    ];
    const [profile] = parseGanymedeConf({ profiles: [{ name: 'Cra', progresses }] });
    expect(Object.keys(profile?.progress ?? {})).toEqual(['11']);
  });

  it('keeps only well-formed step keys and checkbox indexes', () => {
    const steps = {
      '2': { checkboxes: [3, -1, 1.5, '4', 3, 0] },
      abc: { checkboxes: [1] },
      '0x1': { checkboxes: [1] },
      '': { checkboxes: [1] },
      '5': { checkboxes: 'all' },
      '6': null,
    };
    const [profile] = parseGanymedeConf({
      profiles: [{ name: 'Cra', progresses: [{ id: 7, currentStep: 0, steps }] }],
    });
    expect(profile?.progress[7]?.checked).toEqual({ 2: [0, 3] });
  });

  it('ignores prototype and non-numeric step keys without polluting Object.prototype', () => {
    const steps = JSON.parse(
      '{"__proto__":{"checkboxes":[1]},"constructor":{"checkboxes":[1]},"1":{"checkboxes":[2]}}',
    );
    const [profile] = parseGanymedeConf({
      profiles: [{ name: 'Cra', progresses: [{ id: 7, currentStep: 0, steps }] }],
    });
    expect(profile?.progress[7]?.checked).toEqual({ 1: [2] });
    expect(Object.getPrototypeOf(profile?.progress[7]?.checked)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).checkboxes).toBeUndefined();
  });

  it('skips out-of-range steps and checkbox indexes instead of clamping them', () => {
    const steps = {
      '9999': { checkboxes: [999, 1000, 1e9] },
      '10000': { checkboxes: [1] },
      '99999999999999999999': { checkboxes: [1] },
    };
    const progresses = [
      { id: 1, currentStep: 9999, steps },
      { id: 2, currentStep: 10000 },
      { id: 3, currentStep: NaN },
      { id: 4, currentStep: -1 },
    ];
    const [profile] = parseGanymedeConf({ profiles: [{ name: 'Cra', progresses }] });
    expect(Object.keys(profile?.progress ?? {})).toEqual(['1']);
    expect(profile?.progress[1]?.checked).toEqual({ 9999: [999] });
  });

  it('truncates oversized checkbox lists, guide lists and profile lists', () => {
    const checkboxes = Array.from({ length: 500 }, (_, i) => i);
    const progresses = Array.from({ length: 2500 }, (_, i) => ({
      id: i + 1,
      currentStep: 0,
      steps: { '0': { checkboxes } },
    }));
    const profiles = Array.from({ length: 80 }, (_, i) => ({ name: `P${i}`, progresses }));
    const parsed = parseGanymedeConf({ profiles });
    expect(parsed).toHaveLength(50);
    expect(Object.keys(parsed[0]?.progress ?? {})).toHaveLength(2000);
    expect(parsed[0]?.progress[1]?.checked[0]).toHaveLength(200);
  });

  it.each([undefined, null, 'hier', 12])('treats updatedAt %j as undated', (updatedAt) => {
    const [profile] = parseGanymedeConf({
      profiles: [{ name: 'Cra', progresses: [{ id: 7, currentStep: 0, updatedAt }] }],
    });
    expect(profile?.progress[7]?.updatedAt).toBeNull();
  });

  it('keeps the most recent entry when a guide is listed twice', () => {
    const progresses = [
      { id: 7, currentStep: 1, updatedAt: null },
      { id: 7, currentStep: 5, updatedAt: '2026-10-01T00:00:00Z' },
      { id: 7, currentStep: 2, updatedAt: '2026-09-01T00:00:00Z' },
    ];
    const [profile] = parseGanymedeConf({ profiles: [{ name: 'Cra', progresses }] });
    expect(profile?.progress[7]?.currentStep).toBe(5);
  });
});

describe('guideIdsFromPaths', () => {
  it('extracts unique guide ids from <id>.json file names at any depth, Windows or POSIX', () => {
    const paths = [
      'C:\\Users\\a\\AppData\\Roaming\\com.ganymede.ganymede-app\\guides\\12.json',
      'C:\\Users\\a\\AppData\\Roaming\\com.ganymede.ganymede-app\\guides\\fr\\gp\\305.JSON',
      '/home/a/.local/share/com.ganymede.ganymede-app/guides/deep/er/7.json',
      'guides/12.json',
    ];
    expect(guideIdsFromPaths(paths)).toEqual([7, 12, 305]);
  });

  it.each([
    'guides/notes.json',
    'guides/12.json.bak',
    'guides/12.txt',
    'guides/.json',
    'guides/0.json',
    'guides/0x10.json',
    'guides/-3.json',
    'guides/1e3.json',
    'guides/12/',
  ])('ignores %s', (path) => {
    expect(guideIdsFromPaths([path])).toEqual([]);
  });
});

const progress = (currentStep: number, updatedAt: string): GuideProgress => ({
  currentStep,
  checked: {},
  updatedAt,
});

const imported = (
  currentStep: number,
  updatedAt: string | null,
  checked: Record<number, number[]> = {},
): ImportedProgress => ({ currentStep, checked, updatedAt });

const kompasProfiles = (): Profile[] => [
  { id: 'default', name: 'Principal', progress: { 1: progress(4, '2026-11-10T00:00:00.000Z') } },
  { id: 'elo', name: 'Élodie', progress: { 2: progress(9, '2026-11-10T00:00:00.000Z') } },
];

const byId = (profiles: Profile[], id: string) => profiles.find((p) => p.id === id);

describe('mergeProfiles', () => {
  it('merges into the Kompas profile whose name matches regardless of case, accents and spaces', () => {
    const { profiles, summary } = mergeProfiles(
      kompasProfiles(),
      [{ name: '  ELODIE ', progress: { 3: imported(1, '2026-11-01T00:00:00.000Z') } }],
      NOW,
    );
    expect(profiles.map((p) => p.id)).toEqual(['default', 'elo']);
    expect(byId(profiles, 'elo')?.progress[3]?.currentStep).toBe(1);
    expect(summary.profiles).toEqual([
      { profileId: 'elo', name: 'Élodie', status: 'merged', guides: 1, taken: 1 },
    ]);
  });

  it.each<[string, string | null, number]>([
    ['a more recent Ganymède progress replaces the Kompas one', '2026-11-20T00:00:00.000Z', 7],
    ['an older Ganymède progress keeps the Kompas one', '2026-11-01T00:00:00.000Z', 9],
    ['a progress dated the same instant keeps the Kompas one', '2026-11-10T00:00:00.000Z', 9],
    ['an undated Ganymède progress keeps the Kompas one', null, 9],
  ])('per guide, %s', (_name, updatedAt, expectedStep) => {
    const { profiles } = mergeProfiles(
      kompasProfiles(),
      [{ name: 'Élodie', progress: { 2: imported(7, updatedAt) } }],
      NOW,
    );
    expect(byId(profiles, 'elo')?.progress[2]?.currentStep).toBe(expectedStep);
  });

  it('takes the Ganymède steps and checked boxes of the guides it replaces', () => {
    const { profiles } = mergeProfiles(
      kompasProfiles(),
      [{ name: 'Élodie', progress: { 2: imported(7, '2026-11-20T00:00:00.000Z', { 7: [0, 2] }) } }],
      NOW,
    );
    expect(byId(profiles, 'elo')?.progress[2]).toEqual({
      currentStep: 7,
      checked: { 7: [0, 2] },
      updatedAt: '2026-11-20T00:00:00.000Z',
    });
  });

  it('adopts an undated progress for a guide Kompas has none of, without outranking later dated ones', () => {
    const first = mergeProfiles(
      kompasProfiles(),
      [{ name: 'Principal', progress: { 5: imported(3, null) } }],
      NOW,
    );
    expect(byId(first.profiles, 'default')?.progress[5]?.currentStep).toBe(3);

    // Une progression datée, même ancienne, passe devant une progression reprise sans date.
    const second = mergeProfiles(
      first.profiles,
      [{ name: 'Principal', progress: { 5: imported(6, '2020-01-01T00:00:00.000Z') } }],
      NOW,
    );
    expect(byId(second.profiles, 'default')?.progress[5]?.currentStep).toBe(6);
  });

  it('adds unmatched profiles with fresh ids and keeps every Kompas profile and progress', () => {
    const kompas: Profile[] = [
      ...kompasProfiles(),
      // Un identifiant déjà pris ne doit pas être réutilisé, quel que soit son format.
      ...Array.from({ length: 5 }, (_, i) => ({
        id: `g${NOW.getTime().toString(36)}${i}`,
        name: `Autre ${i}`,
        progress: {},
      })),
    ];
    const { profiles, summary } = mergeProfiles(
      kompas,
      [
        { name: 'Cra', progress: { 8: imported(2, null) } },
        { name: 'Sram', progress: {} },
      ],
      NOW,
    );

    expect(profiles.slice(0, kompas.length)).toEqual(kompas);
    const added = profiles.slice(kompas.length);
    expect(added.map((p) => p.name)).toEqual(['Cra', 'Sram']);
    const ids = profiles.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(added[0]?.progress[8]?.currentStep).toBe(2);
    expect(summary.profiles.map((e) => [e.name, e.status, e.guides])).toEqual([
      ['Cra', 'new', 1],
      ['Sram', 'new', 0],
    ]);
  });

  it('collapses imported profiles with the same name into a single new profile', () => {
    const { profiles, summary } = mergeProfiles(
      [],
      [
        { name: 'Cra', progress: { 8: imported(2, '2026-11-01T00:00:00.000Z') } },
        { name: 'crâ', progress: { 9: imported(4, null) } },
      ],
      NOW,
    );
    expect(profiles).toHaveLength(1);
    expect(Object.keys(profiles[0]?.progress ?? {})).toEqual(['8', '9']);
    expect(summary.profiles).toHaveLength(1);
  });

  it('changes nothing when the same import is applied twice', () => {
    const source: ImportedProfile[] = [
      { name: 'Élodie', progress: { 2: imported(7, '2026-11-20T00:00:00.000Z') } },
      { name: 'Principal', progress: { 5: imported(3, null) } },
      { name: 'Cra', progress: { 8: imported(2, null) } },
    ];
    const once = mergeProfiles(kompasProfiles(), source, NOW).profiles;
    const later = new Date(NOW.getTime() + 60_000);
    expect(mergeProfiles(once, source, later).profiles).toBe(once);
  });
});
