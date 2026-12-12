import type { DataFiles } from '../platform/data_files';
import type { HttpGetBytes } from '../platform/http';
import { changedFiles, DATASET_SCHEMA, parseManifest, type Manifest } from './manifest';

// Mise à jour du jeu de données local depuis la release `data`. Seuls les fichiers dont
// l'empreinte a changé sont téléchargés ; tout est vérifié (taille, SHA-256) puis écrit sous un
// nom temporaire avant d'être mis en place, le manifeste local en dernier. Le moindre échec laisse
// la version précédente intacte : le prochain essai recommence.

export const MANIFEST = 'manifest.json';
const PART = '.part';
const MAX_MANIFEST_BYTES = 1024 * 1024;

const decoder = new TextDecoder();

export class IntegrityError extends Error {
  constructor(name: string) {
    super(`${name}: size or SHA-256 does not match the manifest`);
    this.name = 'IntegrityError';
  }
}

export class UnsupportedSchemaError extends Error {
  constructor(schema: number) {
    super(`Dataset schema ${schema} is not supported (expected ${DATASET_SCHEMA})`);
    this.name = 'UnsupportedSchemaError';
  }
}

export async function sha256Hex(data: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Manifeste local, `null` s'il manque ou ne se lit pas. */
export async function readLocalManifest(files: DataFiles): Promise<Manifest | null> {
  const data = await files.read(MANIFEST);
  if (!data) return null;
  try {
    return parseManifest(JSON.parse(decoder.decode(data)));
  } catch {
    return null;
  }
}

export type SyncOptions = {
  files: DataFiles;
  getBytes: HttpGetBytes;
  /** URL du dossier des fichiers, terminée par `/`. */
  baseUrl: string;
  /** Octets reçus sur le total à télécharger. */
  onProgress?: (received: number, total: number) => void;
};

export type SyncResult = { manifest: Manifest; updated: boolean };

export async function syncDataset({
  files,
  getBytes,
  baseUrl,
  onProgress,
}: SyncOptions): Promise<SyncResult> {
  const remoteBytes = await getBytes(
    new URL(MANIFEST, baseUrl).href,
    undefined,
    MAX_MANIFEST_BYTES,
  );
  const remote = parseManifest(JSON.parse(decoder.decode(remoteBytes)));
  if (remote.schema !== DATASET_SCHEMA) throw new UnsupportedSchemaError(remote.schema);

  const local = await readLocalManifest(files);
  const changed = new Set(changedFiles(local, remote));
  // Un fichier connu mais effacé du disque est retéléchargé.
  for (const file of remote.files) {
    if (!changed.has(file) && !(await files.exists(file.name))) changed.add(file);
  }
  const sameManifest = local !== null && JSON.stringify(local) === JSON.stringify(remote);
  if (changed.size === 0 && sameManifest) return { manifest: local, updated: false };

  const todo = [...changed];
  const total = todo.reduce((sum, f) => sum + f.bytes, 0);
  let received = 0;
  onProgress?.(0, total);
  const staged: string[] = [];
  try {
    for (const file of todo) {
      const before = received;
      const data = await getBytes(
        new URL(file.name, baseUrl).href,
        (n) => {
          received += n;
          onProgress?.(Math.min(received, total), total);
        },
        file.bytes,
      );
      received = before + file.bytes;
      // Fenêtre de publication (fichier pas encore à jour derrière un manifeste neuf) comprise :
      // on garde l'ancienne version et on réessaiera plus tard.
      if (data.length !== file.bytes || (await sha256Hex(data)) !== file.sha256) {
        throw new IntegrityError(file.name);
      }
      await files.write(file.name + PART, data);
      staged.push(file.name);
    }
    await files.write(MANIFEST + PART, new TextEncoder().encode(JSON.stringify(remote)));
  } catch (error) {
    await Promise.allSettled([...staged, MANIFEST].map((name) => files.remove(name + PART)));
    throw error;
  }

  for (const name of staged) await files.rename(name + PART, name);
  await files.rename(MANIFEST + PART, MANIFEST);

  // Fichiers d'un ancien jeu de données absents du nouveau.
  const kept = new Set(remote.files.map((f) => f.name));
  await Promise.allSettled(
    (local?.files ?? []).filter((f) => !kept.has(f.name)).map((f) => files.remove(f.name)),
  );
  return { manifest: remote, updated: true };
}
