import { createWriteStream } from 'node:fs';
import { mkdir, rename, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';

// Assets des releases GitHub de dofusdude/dofus3-main (tag = version du jeu).

export const SOURCE_REPO = 'dofusdude/dofus3-main';

type Asset = { name: string; size: number; browser_download_url: string };
export type Release = { tag: string; assets: Asset[] };

const headers = (): Record<string, string> => {
  const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  return {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'kompas-data-pipeline',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

/** Release `gameVersion`, ou la dernière si absente. */
export async function findRelease(gameVersion?: string): Promise<Release> {
  const path = gameVersion ? `tags/${encodeURIComponent(gameVersion)}` : 'latest';
  const res = await fetch(`https://api.github.com/repos/${SOURCE_REPO}/releases/${path}`, {
    headers: headers(),
  });
  if (!res.ok) throw new Error(`GitHub ${SOURCE_REPO} release ${path}: HTTP ${res.status}`);
  const body = (await res.json()) as { tag_name: string; assets: Asset[] };
  return { tag: body.tag_name, assets: body.assets };
}

/**
 * Télécharge (en flux, vers `<nom>.part` puis renommé) les assets `names` absents du cache ou de
 * taille différente. Renvoie le chemin de chacun.
 */
export async function fetchAssets(
  release: Release,
  names: readonly string[],
  cacheDir: string,
  log: (line: string) => void,
): Promise<Map<string, string>> {
  const dir = join(cacheDir, release.tag);
  await mkdir(dir, { recursive: true });
  const paths = new Map<string, string>();
  for (const name of names) {
    const asset = release.assets.find((a) => a.name === name);
    if (!asset) throw new Error(`Asset ${name} missing from ${SOURCE_REPO} ${release.tag}`);
    const path = join(dir, name);
    paths.set(name, path);
    const cached = await stat(path).catch(() => null);
    if (cached?.size === asset.size) continue;
    log(`download ${name} (${(asset.size / 1e6).toFixed(1)} MB)`);
    // Assets publics : pas de jeton (celui d'Actions ne vaut que pour ce dépôt).
    const res = await fetch(asset.browser_download_url, {
      headers: { 'User-Agent': 'kompas-data-pipeline', Accept: 'application/octet-stream' },
    });
    if (!res.ok || !res.body) throw new Error(`Download ${name}: HTTP ${res.status}`);
    await pipeline(
      Readable.fromWeb(res.body as unknown as WebReadableStream<Uint8Array>),
      createWriteStream(`${path}.part`),
    );
    const got = (await stat(`${path}.part`)).size;
    if (got !== asset.size)
      throw new Error(`Download ${name}: ${got} bytes, expected ${asset.size}`);
    await rename(`${path}.part`, path);
  }
  return paths;
}
