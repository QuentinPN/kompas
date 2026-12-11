import { describe, expect, it } from 'vitest';
import { continueEntry, filterGuides, profileGuides } from './library';
import type { GuideProgress } from './types';

const guide = (name: string, lang = 'fr', author: string | null = null) => ({ name, lang, author });

describe('filterGuides', () => {
  const list = [
    guide('Dofus Émeraude', 'fr', 'Léa'),
    guide('Conseil de classe', 'fr'),
    guide('Emerald guide', 'en'),
  ];

  it('matches regardless of accents and case, in both directions', () => {
    expect(filterGuides(list, { query: 'emeraude', lang: '' }).map((g) => g.name)).toEqual([
      'Dofus Émeraude',
    ]);
    expect(filterGuides(list, { query: 'ÉMERAUDE', lang: '' })).toHaveLength(1);
    expect(filterGuides(list, { query: 'lea', lang: '' }).map((g) => g.name)).toEqual([
      'Dofus Émeraude',
    ]);
  });

  it('keeps only the requested language, empty meaning all', () => {
    expect(filterGuides(list, { query: '', lang: 'EN' }).map((g) => g.name)).toEqual([
      'Emerald guide',
    ]);
    expect(filterGuides(list, { query: '', lang: '' })).toHaveLength(3);
  });
});

describe('continueEntry', () => {
  const progress = (updatedAt: string): GuideProgress => ({
    currentStep: 3,
    checked: {},
    updatedAt,
  });
  const cached = [{ id: 1 }, { id: 2 }, { id: 3 }];

  it('picks the cached guide whose progress changed last', () => {
    const profile = {
      progress: {
        1: progress('2026-12-01T10:00:00.000Z'),
        2: progress('2026-12-05T10:00:00.000Z'),
        9: progress('2026-12-09T10:00:00.000Z'), // pas téléchargé
      },
    };
    expect(continueEntry(profile, cached)?.guide.id).toBe(2);
  });

  it('is null when no cached guide has progress', () => {
    expect(
      continueEntry({ progress: { 9: progress('2026-12-09T10:00:00.000Z') } }, cached),
    ).toBeNull();
  });
});

describe('profileGuides', () => {
  const entry: GuideProgress = {
    currentStep: 0,
    checked: {},
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
  const cached = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const main = { progress: { 1: entry, 9: entry } };
  const alt = { progress: { 2: entry, 3: entry } };

  it('lists the downloaded guides opened with the profile, which changes with the profile', () => {
    expect(profileGuides(cached, main).map((g) => g.id)).toEqual([1]);
    expect(profileGuides(cached, alt).map((g) => g.id)).toEqual([2, 3]);
  });

  it('is empty for a profile that opened nothing', () => {
    expect(profileGuides(cached, { progress: {} })).toEqual([]);
  });
});
