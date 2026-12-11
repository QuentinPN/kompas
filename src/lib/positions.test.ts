import { describe, expect, it } from 'vitest';
import { copyText, findPositions, travelCommand } from './positions';

describe('findPositions', () => {
  it('finds positions with their offsets, including negatives and inner spaces', () => {
    const text = 'Go [11,-24] then [ -3 , 7 ] done';
    const found = findPositions(text);
    expect(found.map((f) => f.pos)).toEqual([
      { x: 11, y: -24 },
      { x: -3, y: 7 },
    ]);
    for (const f of found) {
      expect(text.slice(f.start, f.end)).toMatch(/^\[.*\]$/);
    }
    expect(text.slice(found[0]?.start, found[0]?.end)).toBe('[11,-24]');
  });

  it.each(['[a,b]', '[1;2]', '[1,2,3]', '[1.5,2]', '[,]', '11,-24'])('ignores %s', (text) => {
    expect(findPositions(text)).toEqual([]);
  });
});

describe('travelCommand / copyText', () => {
  it('formats the /travel command', () => {
    expect(travelCommand({ x: 11, y: -24 })).toBe('/travel 11 -24');
  });

  it('copies the travel command or a plain position that findPositions parses back', () => {
    const p = { x: -5, y: 8 };
    expect(copyText(p, true)).toBe('/travel -5 8');
    expect(findPositions(copyText(p, false))[0]?.pos).toEqual(p);
  });
});
