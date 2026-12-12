// Manifeste du jeu de données (`manifest.json`, écrit par scripts/data/build.ts) : version du jeu
// et empreinte de chaque fichier publié sur la release `data`.

/** Format des fichiers lus par cette version de Kompas (`SCHEMA` de scripts/data/output.ts). */
export const DATASET_SCHEMA = 1;

export type ManifestFile = { name: string; sha256: string; bytes: number };

export type Manifest = {
  schema: number;
  gameVersion: string;
  builtAt: string;
  files: ManifestFile[];
};

/** Nom de fichier à plat : il devient un chemin sur le disque, sans dossier ni `..`. */
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]+)+$/;
const SHA256 = /^[0-9a-f]{64}$/;

type Raw = Record<string, unknown>;
const isRecord = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

function parseFile(raw: unknown): ManifestFile {
  if (
    !isRecord(raw) ||
    typeof raw.name !== 'string' ||
    !SAFE_NAME.test(raw.name) ||
    raw.name === 'manifest.json' ||
    typeof raw.sha256 !== 'string' ||
    !SHA256.test(raw.sha256) ||
    typeof raw.bytes !== 'number' ||
    !Number.isInteger(raw.bytes) ||
    raw.bytes < 0
  ) {
    throw new Error('Invalid manifest entry');
  }
  return { name: raw.name, sha256: raw.sha256, bytes: raw.bytes };
}

/** Manifeste validé ; lève une erreur si sa forme ou un nom de fichier est invalide. */
export function parseManifest(raw: unknown): Manifest {
  if (
    !isRecord(raw) ||
    typeof raw.schema !== 'number' ||
    typeof raw.gameVersion !== 'string' ||
    !Array.isArray(raw.files)
  ) {
    throw new Error('Invalid manifest');
  }
  const files = raw.files.map(parseFile);
  if (new Set(files.map((f) => f.name)).size !== files.length) {
    throw new Error('Duplicate manifest entry');
  }
  return {
    schema: raw.schema,
    gameVersion: raw.gameVersion,
    builtAt: typeof raw.builtAt === 'string' ? raw.builtAt : '',
    files,
  };
}

/** Fichiers de `remote` à télécharger : absents de `local` ou d'un contenu différent. */
export function changedFiles(local: Manifest | null, remote: Manifest): ManifestFile[] {
  const known = new Map((local?.files ?? []).map((f) => [f.name, f]));
  return remote.files.filter((f) => {
    const old = known.get(f.name);
    return !old || old.sha256 !== f.sha256 || old.bytes !== f.bytes;
  });
}
