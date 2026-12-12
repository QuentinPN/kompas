import { describe, expect, it } from 'vitest';
import {
  applyOutcome,
  reliquatAfterFailure,
  runeOdds,
  runeWarnings,
  runeWeight,
  toForgeData,
  toPercents,
  type WorkLine,
} from './forge';

// Expected values: Assistant Forge v129 (forge/modele_rune.py `case()` and CASES, forge/engine.py,
// data/stats.json) and the approved mockup (Force 34/40, Pa Fo: 22 / 55 / 23 %, reliquat 12 → 9 à 12).

const FORCE = 10;
const VITALITY = 11;
const PA = 1;
const line = (c: number, value: number | null, max: number | null, exo = false): WorkLine => ({
  c,
  min: max === null ? null : 0,
  max,
  value,
  exo,
});

it.each([
  [31, 1, 40, 'f<80'],
  [32, 1, 40, 'f80-95'], // 80 % exactly
  [37, 1, 40, 'f80-95'],
  [38, 1, 40, 'f>=95'], // 95 % exactly
  [39, 1, 40, 'f>=95'], // lands on the max without passing it
  [38, 3, 40, 'depasse'], // would pass the max
  [40, 1, 40, 'depasse'], // already at the max
  [-5, 1, 40, 'f<80'],
  [10, 1, null, 'sans_max'],
  [-10, 1, -5, 'sans_max'], // malus line: no positive max
] as const)('puts %i (+%i) on a line of max %s in case %s', (value, bonus, max, expected) => {
  expect(runeOdds(line(FORCE, value, max), bonus).bucket).toBe(expected);
});

it('gives the 80-95 % odds as whole percents summing to 100', () => {
  const { odds } = runeOdds(line(FORCE, 34, 40), 3);
  expect(toPercents(odds)).toEqual({ sc: 22, sn: 55, ec: 23 });
});

it('gives a PA exo 1 % critical success and no neutral success', () => {
  const { odds } = runeOdds(line(PA, 0, null, true), 1);
  expect(toPercents(odds)).toEqual({ sc: 1, sn: 0, ec: 99 });
});

it('weighs runes without float drift (15 Vitality × 0.2)', () => {
  expect(runeWeight(VITALITY, 15)).toBe(3);
  expect(reliquatAfterFailure(3.2, runeWeight(VITALITY, 15) ?? 0).min).toBe(0.2);
});

it('ranges the reliquat after a neutral or failed rune from reliquat − weight to reliquat, never below 0', () => {
  expect(reliquatAfterFailure(12, 3)).toEqual({ min: 9, max: 12 });
  expect(reliquatAfterFailure(2, 3)).toEqual({ min: 0, max: 2 });
});

describe('runeWarnings', () => {
  const kinds = (lines: WorkLine[], bonus: number, reliquat: number) =>
    runeWarnings(lines, 0, bonus, reliquat).map((w) => w.kind);

  it('warns when over + exo would weigh more than 101', () => {
    // Force 40/40 + Pa Fo: 3 of over weight; a PA exo weighs 100.
    expect(kinds([line(FORCE, 40, 40), line(PA, 1, null, true)], 3, 50)).toContain('overCap');
    expect(kinds([line(FORCE, 40, 40)], 3, 50)).not.toContain('overCap');
  });

  it('warns when reliquat + over cannot pay for a neutral or failed rune', () => {
    expect(kinds([line(FORCE, 10, 40)], 10, 9)).toContain('linesAtRisk');
    expect(kinds([line(FORCE, 10, 40)], 10, 10)).not.toContain('linesAtRisk');
    // Vitality 210/200: 10 points of over weigh 2, so 9 + 2 covers Ra Fo (10).
    expect(kinds([line(FORCE, 10, 40), line(VITALITY, 210, 200)], 10, 9)).not.toContain(
      'linesAtRisk',
    );
  });
});

describe('applyOutcome', () => {
  const lines = [line(FORCE, 34, 40), line(VITALITY, 180, 200)];

  it.each([
    ['sc', 12, 37, 12, false],
    ['sn', 12, 37, 9, false],
    ['ec', 12, 34, 9, false],
    // Reliquat short of the rune weight: max(0, 2 − 3 + lost), lost unknown, taken as 0.
    ['sn', 2, 37, 0, true],
    ['ec', 2, 34, 0, true],
  ] as const)(
    'applies %s from reliquat %i: Force %i, reliquat %i, estimate %s',
    (outcome, before, force, reliquat, estimate) => {
      const next = applyOutcome(lines, 0, 3, before, outcome);
      expect(next?.lines.map((l) => l.value)).toEqual([force, 180]);
      expect(next?.reliquat).toBe(reliquat);
      expect(next?.estimate).toBe(estimate);
    },
  );
});

it('keeps results finite when an input is absurd', () => {
  const range = reliquatAfterFailure(Number.POSITIVE_INFINITY, 3);
  expect(Number.isFinite(range.min) && Number.isFinite(range.max)).toBe(true);
});

it('names characteristics from their effect templates', () => {
  const { labels } = toForgeData({
    stats: [
      { c: 88, n: { fr: '#1{{~1~2 à }}#2 Dommage{{~ps}}{{~zs}} Terre' } },
      { c: 18, n: { fr: '#1{{~1~2 à }}#2% Critique' } },
    ],
  });
  expect(labels).toEqual(
    new Map([
      [88, 'Dommages Terre'],
      [18, '% Critique'],
    ]),
  );
});
