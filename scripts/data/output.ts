import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join, sep } from 'node:path';

/**
 * Version du format des fichiers produits ; à incrémenter à tout changement incompatible. Le
 * workflow `data.yml` reconstruit le jeu de données quand elle change.
 */
export const SCHEMA = 1;

/** JSON compact aux clés triées : deux constructions des mêmes données donnent les mêmes octets. */
export function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    typeof v === 'object' && v !== null && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  );
}

export const sha256 = (data: Buffer | string): string =>
  createHash('sha256').update(data).digest('hex');

/** Fichiers qui déterminent la sortie du pipeline, chemins relatifs à la racine du dépôt. */
async function pipelineFiles(root: string): Promise<string[]> {
  const entries = await readdir(join(root, 'scripts/data'), { recursive: true });
  const sources = entries
    .map((e) => `scripts/data/${e.split(sep).join('/')}`)
    .filter(
      (p) =>
        (p.endsWith('.ts') && !p.endsWith('.test.ts')) ||
        (p.startsWith('scripts/data/curated/') && p.includes('.')),
    );
  return [...sources, 'src/lib/tools/boss_memos.json', 'src/lib/tools/forge_data.json'].sort();
}

/**
 * Empreinte du pipeline (sources, listes établies à la main, mémos des boss, table de forgemagie) : le workflow `data.yml`
 * reconstruit le jeu de données quand elle change, même sans nouvelle version du jeu.
 */
export async function pipelineHash(root: string): Promise<string> {
  const hash = createHash('sha256');
  for (const path of await pipelineFiles(root)) {
    const data = await readFile(join(root, path));
    hash.update(`${path}\0${data.length}\0`).update(data);
  }
  return hash.digest('hex');
}
