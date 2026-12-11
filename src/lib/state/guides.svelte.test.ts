import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Guide } from '../types';

const fetchGuide = vi.hoisted(() => vi.fn());
vi.mock('../api', () => ({ fetchGuide }));

import { downloadGuide, guides } from './guides.svelte';

const guide = (id: number): Guide =>
  ({ id, name: `G${id}`, updatedAt: '2026-01-01', steps: [] }) as unknown as Guide;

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
});
