import { describe, expect, it } from 'vitest';
import { nextParisDates, parisDateToInstant } from './almanax_days';
import { toParisDate } from './api';

describe('nextParisDates', () => {
  it.each([
    ['month rollover', '2026-01-30T12:00:00Z', ['2026-01-31', '2026-02-01', '2026-02-02']],
    ['year rollover', '2026-12-30T12:00:00Z', ['2026-12-31', '2027-01-01', '2027-01-02']],
    ['leap day', '2028-02-28T12:00:00Z', ['2028-02-29', '2028-03-01']],
    // 23:30 UTC est déjà le lendemain à Paris : « aujourd'hui » est le 11, pas le 10.
    ['Paris day ahead of UTC', '2026-12-10T23:30:00Z', ['2026-12-12', '2026-12-13']],
    // Passage à l'heure d'été (29/03) : jour de 23 h.
    ['spring DST change', '2026-03-28T23:30:00Z', ['2026-03-30', '2026-03-31', '2026-04-01']],
    // Retour à l'heure d'hiver (25/10) : jour de 25 h, +24 h depuis 00:30 retomberait le 25.
    ['autumn DST change', '2026-10-24T22:30:00Z', ['2026-10-26', '2026-10-27']],
  ])('%s', (_name, now, expected) => {
    expect(nextParisDates(new Date(now), expected.length)).toEqual(expected);
  });
});

describe('parisDateToInstant', () => {
  it.each(['2026-03-29', '2026-07-01', '2026-10-25', '2026-12-31'])(
    'falls on the same Paris day for %s',
    (iso) => {
      expect(toParisDate(parisDateToInstant(iso))).toBe(iso);
    },
  );
});
