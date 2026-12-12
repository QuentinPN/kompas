import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Guide } from '../types';

const fetchGuide = vi.hoisted(() => vi.fn());
vi.mock('../api', () => ({ fetchGuide }));

import { downloadGuide, guides, onGuideReplaced } from './guides.svelte';

const guide = (id: number, stepIds: number[] = []): Guide =>
  ({
    id,
    name: `G${id}`,
    updatedAt: '2026-01-01',
    steps: stepIds.map((s) => ({ id: s, html: '' })),
  }) as unknown as Guide;

describe('downloadGuide', () => {
  beforeEach(() => fetchGuide.mockReset());

  it('shares the running download and keeps the id marked until it ends', async () => {
    let finish: (g: Guide) => void = () => {};
    fetchGuide.mockReturnValue(new Promise<Guide>((resolve) => (finish = resolve)));
    const first = downloadGuide(5);
    const second = downloadGuide(5);
    expect(fetchGuide).toHaveBeenCalledTimes(1);
    finish(guide(5));
    await Promise.all([first, second]);
    expect(guides.downloading.has(5)).toBe(false);
    expect(guides.cached.map((g) => g.id)).toContain(5);
  });

  it('hands over the version read from the cache before it is overwritten', async () => {
    const replaced: [number[], number[]][] = [];
    onGuideReplaced((previous, next) =>
      replaced.push([previous.steps.map((s) => s.id), next.steps.map((s) => s.id)]),
    );
    fetchGuide.mockResolvedValueOnce(guide(9, [1, 2]));
    await downloadGuide(9);
    // Nouveau lancement : seul le cache sur disque connaît l'ancienne version.
    guides.loaded.clear();
    fetchGuide.mockResolvedValueOnce(guide(9, [1, 3]));
    await downloadGuide(9);
    expect(replaced).toEqual([
      [
        [1, 2],
        [1, 3],
      ],
    ]);
  });
});
