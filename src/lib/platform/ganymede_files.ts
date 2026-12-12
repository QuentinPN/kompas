import { isTauri } from '@tauri-apps/api/core';
import { BaseDirectory, sep } from '@tauri-apps/api/path';
import { open } from '@tauri-apps/plugin-dialog';
import { exists, readDir, readTextFile } from '@tauri-apps/plugin-fs';

// Seul point d'entrée vers plugin-fs et plugin-dialog : lecture seule des données de Ganymède.
// Accès limités par la capacité de la fenêtre principale à `$DATA/com.ganymede.ganymede-app`
// (%APPDATA% sous Windows) et au fichier choisi dans la boîte de dialogue. Hors Tauri : rien.

/** Fichier de configuration de Ganymède et dossier qui le contient (où chercher `guides`). */
export type GanymedeSource = { conf: string; dir: string; baseDir?: BaseDirectory };

const APP_DIR = 'com.ganymede.ganymede-app';
/** Profondeur maximale parcourue sous `guides`. */
const MAX_DEPTH = 8;

const optionsOf = (source: GanymedeSource) =>
  source.baseDir === undefined ? undefined : { baseDir: source.baseDir };

/** Configuration de Ganymède à son emplacement habituel, ou `null` si elle n'y est pas. */
export async function findGanymedeConf(): Promise<GanymedeSource | null> {
  if (!isTauri()) return null;
  const source: GanymedeSource = {
    conf: `${APP_DIR}${sep()}conf.json`,
    dir: APP_DIR,
    baseDir: BaseDirectory.Data,
  };
  try {
    return (await exists(source.conf, optionsOf(source))) ? source : null;
  } catch {
    return null;
  }
}

/** Demande le fichier de configuration à l'utilisateur ; `null` s'il annule. */
export async function pickGanymedeConf(filterName: string): Promise<GanymedeSource | null> {
  if (!isTauri()) return null;
  const path = await open({
    multiple: false,
    directory: false,
    filters: [{ name: filterName, extensions: ['json'] }],
  });
  if (typeof path !== 'string') return null;
  const cut = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  return { conf: path, dir: path.slice(0, Math.max(cut, 0)) };
}

async function listFiles(
  dir: string,
  options: { baseDir: BaseDirectory } | undefined,
  depth: number,
): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await readDir(dir, options)) {
    const path = `${dir}${sep()}${entry.name}`;
    if (entry.isFile) files.push(path);
    else if (entry.isDirectory && depth < MAX_DEPTH) {
      // Un sous-dossier illisible n'empêche pas de lire les autres.
      files.push(...(await listFiles(path, options, depth + 1).catch(() => [])));
    }
  }
  return files;
}

/**
 * Contenu du fichier de configuration (JSON, rejette s'il est illisible ou invalide) et chemins
 * des fichiers du dossier `guides` voisin, à toute profondeur. Ce dossier est facultatif : hors
 * de l'emplacement habituel, il n'est en général pas accessible et la liste est vide.
 */
export async function readGanymedeData(
  source: GanymedeSource,
): Promise<{ conf: unknown; guidePaths: string[] }> {
  const options = optionsOf(source);
  const conf: unknown = JSON.parse(await readTextFile(source.conf, options));
  const guidePaths = source.dir
    ? await listFiles(`${source.dir}${sep()}guides`, options, 0).catch(() => [])
    : [];
  return { conf, guidePaths };
}
