import { isTauri } from '@tauri-apps/api/core';
import {
  BaseDirectory,
  exists,
  mkdir,
  readFile,
  remove,
  rename,
  writeFile,
} from '@tauri-apps/plugin-fs';

// Seul point d'entrée vers plugin-fs pour le jeu de données : fichiers à plat dans
// `$APPDATA/game-data/` (capability `fs:*` limitée à ce dossier). Hors Tauri (navigateur,
// `pnpm dev`), un dossier en mémoire.

export interface DataFiles {
  /** Contenu du fichier, `null` s'il n'existe pas. */
  read(name: string): Promise<Uint8Array | null>;
  exists(name: string): Promise<boolean>;
  write(name: string, data: Uint8Array): Promise<void>;
  /** Remplace `to` s'il existe. */
  rename(from: string, to: string): Promise<void>;
  /** Sans effet si le fichier n'existe pas. */
  remove(name: string): Promise<void>;
}

export function createMemoryDataFiles(): DataFiles {
  const files = new Map<string, Uint8Array>();
  return {
    async read(name) {
      const data = files.get(name);
      return data ? data.slice() : null;
    },
    async exists(name) {
      return files.has(name);
    },
    async write(name, data) {
      files.set(name, data.slice());
    },
    async rename(from, to) {
      const data = files.get(from);
      if (!data) throw new Error(`No such file: ${from}`);
      files.set(to, data);
      files.delete(from);
    },
    async remove(name) {
      files.delete(name);
    },
  };
}

const DIR = 'game-data';
const baseDir = BaseDirectory.AppData;
const path = (name: string) => `${DIR}/${name}`;

function createTauriDataFiles(): DataFiles {
  let ready: Promise<void> | null = null;
  const ensureDir = () => {
    ready ??= mkdir(DIR, { baseDir, recursive: true }).catch((error: unknown) => {
      ready = null;
      throw error;
    });
    return ready;
  };
  return {
    async read(name) {
      if (!(await exists(path(name), { baseDir }))) return null;
      return readFile(path(name), { baseDir });
    },
    exists: (name) => exists(path(name), { baseDir }),
    async write(name, data) {
      await ensureDir();
      await writeFile(path(name), data, { baseDir });
    },
    rename: (from, to) =>
      rename(path(from), path(to), { oldPathBaseDir: baseDir, newPathBaseDir: baseDir }),
    async remove(name) {
      if (await exists(path(name), { baseDir })) await remove(path(name), { baseDir });
    },
  };
}

let opened: DataFiles | null = null;

export function openDataFiles(): DataFiles {
  opened ??= isTauri() ? createTauriDataFiles() : createMemoryDataFiles();
  return opened;
}
