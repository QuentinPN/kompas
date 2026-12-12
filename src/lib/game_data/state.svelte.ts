import { openDataFiles } from '../platform/data_files';
import { httpGetBytes } from '../platform/http';
import { report } from '../report';
import { readLocalManifest, syncDataset } from './sync';
import { parseTarIndex, type TarEntry } from './tar';

// Jeu de données du jeu (boss, grimoire, compagnons, lexique, images), construit par
// scripts/data et publié sur la release `data` du dépôt. La fenêtre principale le vérifie au
// démarrage puis toutes les 24 h ; les outils lisent les fichiers sur le disque.

const RELEASE_URL = 'https://github.com/QuentinPN/kompas/releases/download/data/';
const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
/** Délais avant les reprises successives d'une synchronisation en échec, puis plus rien jusqu'au prochain contrôle. */
const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 30 * 60_000];

/**
 * Dossier des fichiers. En développement seulement, `VITE_KOMPAS_DATA_URL` le remplace (par
 * exemple `/dist-data/` servi par Vite après `pnpm data:build`) ; ignoré dans un build.
 */
function baseUrl(): string {
  const override = import.meta.env.DEV ? import.meta.env.VITE_KOMPAS_DATA_URL : undefined;
  if (!override) return RELEASE_URL;
  return new URL(override.endsWith('/') ? override : `${override}/`, window.location.href).href;
}

export type GameDataStatus = 'missing' | 'downloading' | 'ready' | 'error';

/**
 * `ready` dès qu'une version complète est sur le disque, y compris pendant une mise à jour ou
 * après son échec ; `downloading` et `error` seulement quand rien n'est utilisable. `progress` :
 * pourcentage du premier téléchargement. `revision` change quand de nouveaux fichiers sont en
 * place : les outils rechargent alors leurs données.
 */
export const gameData = $state<{
  status: GameDataStatus;
  progress: number | null;
  gameVersion: string | null;
  revision: number;
}>({ status: 'missing', progress: null, gameVersion: null, revision: 0 });

let running: Promise<void> | null = null;
let started = false;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let failures = 0;

async function check(): Promise<void> {
  clearTimeout(retryTimer);
  if (gameData.status !== 'ready') {
    gameData.status = 'downloading';
    gameData.progress = 0;
  }
  try {
    const { manifest, updated } = await syncDataset({
      files: openDataFiles(),
      getBytes: httpGetBytes,
      baseUrl: baseUrl(),
      onProgress: (received, total) => {
        if (gameData.status === 'downloading') {
          gameData.progress = total > 0 ? Math.floor((received * 100) / total) : 0;
        }
      },
    });
    if (updated) {
      resetCaches();
      gameData.revision++;
    }
    gameData.gameVersion = manifest.gameVersion;
    gameData.status = 'ready';
    failures = 0;
  } catch (error) {
    console.error('Données du jeu', error);
    if (failures < RETRY_DELAYS_MS.length) {
      retryTimer = setTimeout(() => void run(), RETRY_DELAYS_MS[failures++]);
    }
    if (gameData.status !== 'ready') gameData.status = 'error';
  } finally {
    gameData.progress = null;
  }
}

function run(): Promise<void> {
  running ??= check().finally(() => (running = null));
  return running;
}

/** Vérifie la release et télécharge ce qui a changé ; un appel en cours est partagé. */
export function refreshGameData(): Promise<void> {
  failures = 0;
  return run();
}

/** Fenêtre principale : version locale, vérification immédiate puis toutes les 24 h. */
export async function startGameData(): Promise<void> {
  if (started) return;
  started = true;
  const local = await readLocalManifest(openDataFiles()).catch(() => null);
  if (local) {
    gameData.gameVersion = local.gameVersion;
    gameData.status = 'ready';
  }
  void refreshGameData();
  setInterval(() => void refreshGameData(), CHECK_INTERVAL_MS);
}

// --- Lecture des fichiers ------------------------------------------------------------------

/** Fichier absent du jeu de données téléchargé (publié par une version plus ancienne du pipeline). */
export class MissingGameFileError extends Error {
  constructor(name: string) {
    super(`${name} is missing`);
  }
}

const decoder = new TextDecoder();
const parsed = new Map<string, Promise<unknown>>();

/** Contenu JSON d'un fichier du jeu de données, lu une fois par version. */
export function loadGameJson(name: string): Promise<unknown> {
  let pending = parsed.get(name);
  if (!pending) {
    pending = openDataFiles()
      .read(name)
      .then((data) => {
        if (!data) throw new MissingGameFileError(name);
        return JSON.parse(decoder.decode(data)) as unknown;
      });
    parsed.set(name, pending);
    pending.catch(() => parsed.delete(name));
  }
  return pending;
}

// --- Images (`images.tar`) -----------------------------------------------------------------

let tar: { bytes: Uint8Array; index: Map<string, TarEntry> } | null = null;
let tarLoading: Promise<void> | null = null;
const urls = new Map<string, string>();
/** Change quand l'archive est lue : les images affichées sont recalculées. */
const images = $state({ version: 0 });

function loadTar(): void {
  tarLoading ??= openDataFiles()
    .read('images.tar')
    .then((bytes) => {
      if (!bytes) return;
      tar = { bytes, index: parseTarIndex(bytes) };
      images.version++;
    })
    .catch(report('images.tar'));
}

/**
 * URL `blob:` d'une image de l'archive (`spells/123.png`…), créée à la première demande ;
 * `null` tant que l'archive n'est pas lue ou si l'image n'y est pas. Réactif.
 */
export function gameImage(path: string): string | null {
  void images.version;
  if (!tar) {
    loadTar();
    return null;
  }
  const cached = urls.get(path);
  if (cached) return cached;
  const entry = tar.index.get(path);
  if (!entry) return null;
  const bytes = tar.bytes.subarray(entry.offset, entry.offset + entry.size);
  const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], {
    type: 'image/png',
  });
  const url = URL.createObjectURL(blob);
  urls.set(path, url);
  return url;
}

/** Image d'un élément : URL distante telle quelle, sinon chemin dans `images.tar`. */
export const imageSource = (img: string | null): string | null =>
  img === null ? null : /^https?:/.test(img) ? img : gameImage(img);

function resetCaches(): void {
  parsed.clear();
  for (const url of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
  tar = null;
  tarLoading = null;
  images.version++;
}
