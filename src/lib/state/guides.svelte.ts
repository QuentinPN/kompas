import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import { fetchGuide } from '../api';
import { report } from '../report';
import { openStore, STORE_FILES } from '../platform/store';
import {
  cacheGuide,
  deleteCachedGuide,
  getCachedGuide,
  listCachedGuides,
} from '../storage/guide_cache';
import type { Guide } from '../types';

// Guides téléchargés (cache local `guides.json`). Les guides complets ne sont chargés qu'à la
// demande ; la liste n'en garde que les métadonnées. Le téléchargement, la mise à jour et la
// suppression n'ont lieu que dans la fenêtre principale (seul écrivain).

export type CachedGuideMeta = Omit<Guide, 'steps'> & { stepCount: number };

class GuidesState {
  /** Guides téléchargés, triés par nom. Rempli par `refreshCachedGuides()`. */
  cached = $state.raw<CachedGuideMeta[]>([]);
  /** Guides complets déjà lus du cache ou téléchargés (valeurs non réactives en profondeur). */
  readonly loaded = new SvelteMap<number, Guide>();
  /** Téléchargements en cours. */
  readonly downloading = new SvelteSet<number>();
  /** Change à chaque téléchargement, mise à jour ou suppression (diffusé aux fenêtres détachées). */
  version = $state(0);
}

export const guides = new GuidesState();

const reading = new Map<number, Promise<Guide | null>>();
const downloads = new Map<number, Promise<Guide>>();
const changeListeners = new Set<() => void>();
const replaceListeners = new Set<(previous: Guide, next: Guide) => void>();

/** Appelle `cb` après chaque changement du cache local (fenêtre principale : pour le diffuser). */
export function onGuidesChange(cb: () => void): void {
  changeListeners.add(cb);
}

/**
 * Appelle `cb` quand un guide déjà téléchargé est remplacé par une nouvelle version, avec
 * l'ancienne lue avant l'écrasement (fenêtre principale : recalage de la progression, toast).
 */
export function onGuideReplaced(cb: (previous: Guide, next: Guide) => void): void {
  replaceListeners.add(cb);
}

function changed(): void {
  guides.version++;
  changeListeners.forEach((cb) => cb());
}

/**
 * Version du cache reçue de la fenêtre principale : si elle diffère de la nôtre, les guides lus
 * sont écartés et la liste est relue depuis le store.
 */
export function applyGuidesVersion(version: number): void {
  if (version === guides.version) return;
  guides.version = version;
  guides.loaded.clear();
  refreshCachedGuides().catch(report('Guides téléchargés'));
}

const guideStore = () => openStore(STORE_FILES.guides);

function toMeta({ steps, ...meta }: Guide): CachedGuideMeta {
  return { ...meta, stepCount: steps.length };
}

const byName = (a: CachedGuideMeta, b: CachedGuideMeta) => a.name.localeCompare(b.name, 'fr');

function remember(guide: Guide): void {
  guides.loaded.set(guide.id, guide);
  const meta = toMeta(guide);
  guides.cached = [...guides.cached.filter((g) => g.id !== guide.id), meta].sort(byName);
  changed();
}

/** Relit la liste des guides téléchargés. */
export async function refreshCachedGuides(): Promise<void> {
  const list = await listCachedGuides(await guideStore());
  guides.cached = list.map(toMeta).sort(byName);
}

export function isCached(id: number): boolean {
  return guides.loaded.has(id) || guides.cached.some((g) => g.id === id);
}

/** Guide complet depuis le cache local, ou `null` s'il n'est pas téléchargé. */
export function loadGuide(id: number): Promise<Guide | null> {
  const known = guides.loaded.get(id);
  if (known) return Promise.resolve(known);
  let pending = reading.get(id);
  if (!pending) {
    pending = guideStore()
      .then((store) => getCachedGuide(store, id))
      .then((guide) => {
        if (guide) guides.loaded.set(id, guide);
        return guide;
      })
      .finally(() => reading.delete(id));
    reading.set(id, pending);
  }
  return pending;
}

/** Télécharge (ou met à jour) un guide et le garde dans le cache local. */
export function downloadGuide(id: number): Promise<Guide> {
  // Un second appel pour le même guide partage le téléchargement en cours.
  const running = downloads.get(id);
  if (running) return running;
  guides.downloading.add(id);
  const download = (async () => {
    const guide = await fetchGuide(id);
    // L'ancienne version est lue avant d'être écrasée : la progression est recalée sur elle.
    const previous = await loadGuide(id);
    await cacheGuide(await guideStore(), guide);
    // Le nouveau guide est annoncé avant le recalage : les fenêtres détachées n'appliquent pas les nouveaux indices à l'ancien guide.
    remember(guide);
    if (previous) replaceListeners.forEach((cb) => cb(previous, guide));
    return guide;
  })().finally(() => {
    downloads.delete(id);
    guides.downloading.delete(id);
  });
  downloads.set(id, download);
  return download;
}

/**
 * Re-télécharge un guide déjà présent (son `updatedAt` distant est plus récent). Seul chemin de
 * mise à jour : badge de la bibliothèque, pastille du lecteur et mise à jour automatique.
 */
export const updateGuide = downloadGuide;

/** Vrai si la version distante (`updatedAt` de la liste) est plus récente que la copie locale. */
export function hasUpdate(id: number, remoteUpdatedAt: string): boolean {
  const local = guides.cached.find((g) => g.id === id);
  if (!local || !remoteUpdatedAt) return false;
  return Date.parse(remoteUpdatedAt) > Date.parse(local.updatedAt);
}

/** Supprime la copie locale ; les onglets et la progression du guide sont conservés. */
export async function deleteGuide(id: number): Promise<void> {
  await deleteCachedGuide(await guideStore(), id);
  guides.loaded.delete(id);
  guides.cached = guides.cached.filter((g) => g.id !== id);
  changed();
}

/** Nom affichable d'un guide, même non chargé. */
export function guideName(id: number): string | null {
  return guides.loaded.get(id)?.name ?? guides.cached.find((g) => g.id === id)?.name ?? null;
}
