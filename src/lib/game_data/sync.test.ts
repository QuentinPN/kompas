import { describe, expect, it } from 'vitest';
import { createMemoryDataFiles, type DataFiles } from '../platform/data_files';
import { parseManifest, type Manifest } from './manifest';
import { IntegrityError, MANIFEST, sha256Hex, syncDataset, UnsupportedSchemaError } from './sync';

const BASE = 'https://example.test/data/';
const encode = (text: string) => new TextEncoder().encode(text);
const decode = (data: Uint8Array | null) => (data ? new TextDecoder().decode(data) : null);

async function manifestOf(files: Record<string, string>, schema = 1): Promise<Manifest> {
  return {
    schema,
    gameVersion: 'v',
    builtAt: '',
    files: await Promise.all(
      Object.entries(files).map(async ([name, text]) => ({
        name,
        sha256: await sha256Hex(encode(text)),
        bytes: encode(text).length,
      })),
    ),
  };
}

/** Serveur : `manifest` publié et contenu servi pour chaque fichier ; URLs demandées. */
function server(manifest: Manifest, served: Record<string, string>) {
  const requested: string[] = [];
  const getBytes = async (url: string) => {
    requested.push(url.slice(BASE.length));
    if (url === BASE + MANIFEST) return encode(JSON.stringify(manifest));
    const text = served[url.slice(BASE.length)];
    if (text === undefined) throw new Error(`404 ${url}`);
    return encode(text);
  };
  return { requested, getBytes };
}

async function installed(files: Record<string, string>): Promise<DataFiles> {
  const disk = createMemoryDataFiles();
  for (const [name, text] of Object.entries(files)) await disk.write(name, encode(text));
  await disk.write(MANIFEST, encode(JSON.stringify(await manifestOf(files))));
  return disk;
}

describe('syncDataset', () => {
  it('downloads only the files whose content changed', async () => {
    const disk = await installed({ 'a.json': 'A1', 'b.json': 'B1' });
    const next = { 'a.json': 'A1', 'b.json': 'B2', 'c.json': 'C1' };
    const { requested, getBytes } = server(await manifestOf(next), next);

    const result = await syncDataset({ files: disk, getBytes, baseUrl: BASE });

    expect(result.updated).toBe(true);
    expect(requested.sort()).toEqual(['b.json', 'c.json', MANIFEST]);
    expect(decode(await disk.read('b.json'))).toBe('B2');
    expect(decode(await disk.read('c.json'))).toBe('C1');
    expect(parseManifest(JSON.parse(decode(await disk.read(MANIFEST)) ?? ''))).toEqual(
      await manifestOf(next),
    );
  });

  it('keeps the previous version when a downloaded file does not match its SHA-256', async () => {
    const disk = await installed({ 'a.json': 'A1', 'b.json': 'B1' });
    const oldManifest = decode(await disk.read(MANIFEST));
    // Manifeste neuf, mais le serveur sert encore l'ancien `b.json` (même taille).
    const { getBytes } = server(await manifestOf({ 'a.json': 'A2', 'b.json': 'B2' }), {
      'a.json': 'A2',
      'b.json': 'B1',
    });

    await expect(syncDataset({ files: disk, getBytes, baseUrl: BASE })).rejects.toBeInstanceOf(
      IntegrityError,
    );

    expect(decode(await disk.read('a.json'))).toBe('A1');
    expect(decode(await disk.read('b.json'))).toBe('B1');
    expect(decode(await disk.read(MANIFEST))).toBe(oldManifest);
    expect(await disk.exists('a.json.part')).toBe(false);
  });

  it('does not install a dataset of another schema', async () => {
    const disk = await installed({ 'a.json': 'A1' });
    const next = { 'a.json': 'A2' };
    const { getBytes } = server(await manifestOf(next, 2), next);

    await expect(syncDataset({ files: disk, getBytes, baseUrl: BASE })).rejects.toBeInstanceOf(
      UnsupportedSchemaError,
    );
    expect(decode(await disk.read('a.json'))).toBe('A1');
  });
});

describe('parseManifest', () => {
  it.each(['../a.json', 'dir/a.json', 'a\\b.json', '.hidden', 'manifest.json'])(
    'rejects the file name %j, which would escape or overwrite the data folder',
    (name) => {
      const raw = {
        schema: 1,
        gameVersion: 'v',
        files: [{ name, sha256: 'a'.repeat(64), bytes: 1 }],
      };
      expect(() => parseManifest(raw)).toThrow();
    },
  );
});
