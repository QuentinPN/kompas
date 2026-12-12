import { describe, expect, it } from 'vitest';
import { bossFlee, bossTackle, playerOdds, weakestElements } from './boss_calc';
import type { BossGrade } from './bosses';

/** Gelée Royale Bleuet, grade 1 (DofusDB). */
const grade = (overrides: Partial<BossGrade> = {}): BossGrade => ({
  grade: 1,
  level: 60,
  lifePoints: 1400,
  actionPoints: 10,
  movementPoints: 5,
  agility: 250,
  wisdom: 150,
  tackleBonus: 0,
  tackleEvade: 0,
  paLostDodge: -4,
  mpLostDodge: 0,
  reductionNeutral: 70,
  reductionEarth: 70,
  reductionFire: 70,
  reductionWater: -10,
  reductionAir: 70,
  ...overrides,
});

const stats = (fuite: number, retraitPA = 0, retraitPM = 0) => ({ fuite, retraitPA, retraitPM });

describe('boss tackle and flee', () => {
  it('add agility / 10 rounded down to their own bonus', () => {
    const g = grade({ agility: 259, tackleBonus: 3, tackleEvade: -1 });
    expect(bossTackle(g)).toBe(28);
    expect(bossFlee(g)).toBe(24);
  });
});

describe('playerOdds', () => {
  it.each([
    [40, 42 / 54],
    [0, 2 / 54],
    [200, 1],
  ])('flees a tackle of 25 with fuite %i at %f', (fuite, expected) => {
    expect(playerOdds(grade(), stats(fuite)).flee).toBeCloseTo(expected, 6);
  });

  it.each([
    // Esquive PA = 15 - 4 = 11, esquive PM = 15 + 0 = 15.
    [10, 12, 5 / 11, 6 / 15],
    [40, 40, 1, 1],
    [0, 0, 0, 0],
  ])('removes AP with retrait %i and MP with retrait %i', (pa, pm, ap, mp) => {
    const odds = playerOdds(grade(), stats(0, pa, pm));
    expect(odds.removeAp).toBeCloseTo(ap, 6);
    expect(odds.removeMp).toBeCloseTo(mp, 6);
  });

  it('counts a boss dodge below 1 as 1', () => {
    const odds = playerOdds(grade({ wisdom: 0, paLostDodge: -4 }), stats(0, 1));
    expect(odds.removeAp).toBe(0.5);
  });

  it('gives no odds when a field they need is missing', () => {
    expect(playerOdds(grade({ agility: null }), stats(40, 10, 10))).toEqual({
      flee: null,
      removeAp: expect.any(Number),
      removeMp: expect.any(Number),
    });
    expect(playerOdds(grade({ mpLostDodge: null }), stats(40, 10, 10)).removeMp).toBeNull();
    expect(bossTackle(grade({ tackleBonus: null }))).toBeNull();
  });
});

describe('weakestElements', () => {
  it('picks the lowest resistances, and none when they are all equal', () => {
    expect(weakestElements(grade())).toEqual(['water']);
    expect(weakestElements(grade({ reductionAir: -10 }))).toEqual(['water', 'air']);
    expect(weakestElements(grade({ reductionWater: 70 }))).toEqual([]);
  });
});
