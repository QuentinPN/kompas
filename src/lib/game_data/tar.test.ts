import { describe, expect, it } from 'vitest';
import { writeTar } from '../../../scripts/data/tar';
import { parseTarIndex } from './tar';

describe('parseTarIndex', () => {
  it('locates every file of an archive written by the data pipeline', () => {
    const files = new Map([
      ['spells/1.png', Buffer.from('a')],
      ['monsters/20.png', Buffer.alloc(512, 7)],
      ['heads/10.png', Buffer.alloc(700, 3)],
      ['empty.png', Buffer.alloc(0)],
    ]);
    const tar = new Uint8Array(writeTar(files));

    const index = parseTarIndex(tar);

    expect([...index.keys()].sort()).toEqual([...files.keys()].sort());
    for (const [name, data] of files) {
      const entry = index.get(name);
      expect(entry && Buffer.from(tar.subarray(entry.offset, entry.offset + entry.size))).toEqual(
        data,
      );
    }
  });
});
