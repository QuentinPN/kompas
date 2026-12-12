import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import { fetchGuides } from '../api';
import { report } from '../report';
import type { GuideStatus, GuideSummary } from '../types';
import { isMainWindow, settings } from './app.svelte';
import { guides, hasUpdate, updateGuide } from './guides.svelte';

// Listes distantes des guides (fenêtre principale) : chargées à la première demande de chaque
// catégorie, gardées en mémoire pour la session. Un échec n'est jamais rejoué tout seul : seul
// « Réessayer » relance. Elles servent à la bibliothèque et à repérer les mises à jour des guides
// téléchargés, appliquées automatiquement si le réglage `autoUpdateGuides` est actif.

export type RemoteStatus = Exclude<GuideStatus, 'draft'>;

class RemoteLists {
  readonly lists = new SvelteMap<RemoteStatus, GuideSummary[]>();
  readonly loading = new SvelteSet<RemoteStatus>();
  readonly failed = new SvelteSet<RemoteStatus>();
  /** `updatedAt` distant de chaque guide des listes chargées. */
  dates = $derived.by(() => {
    const dates = new Map<number, string>();
    for (const list of this.lists.values()) for (const g of list) dates.set(g.id, g.updatedAt);
    return dates;
  });
}

export const remote = new RemoteLists();

const pending = new Map<RemoteStatus, Promise<void>>();

/** Charge une catégorie (une fois par session, sauf `force`). Ne rejette jamais. */
export function loadStatus(status: RemoteStatus, force = false): Promise<void> {
  const running = pending.get(status);
  if (running) return running;
  if (!force && (remote.lists.has(status) || remote.failed.has(status))) return Promise.resolve();
  remote.loading.add(status);
  remote.failed.delete(status);
  const load = fetchGuides(status)
    .then((list) => {
      remote.lists.set(status, list);
      autoUpdateGuides();
    })
    .catch(() => {
      remote.failed.add(status);
    })
    .finally(() => {
      pending.delete(status);
      remote.loading.delete(status);
    });
  pending.set(status, load);
  return load;
}

/** Catégories des guides téléchargés (les brouillons ne sont dans aucune liste). */
export function cachedStatuses(): RemoteStatus[] {
  const statuses = new Set<RemoteStatus>();
  for (const g of guides.cached) if (g.status !== 'draft') statuses.add(g.status);
  return [...statuses];
}

/** Vrai si le guide téléchargé a une version distante plus récente (listes chargées). */
export function guideUpdateAvailable(id: number): boolean {
  const date = remote.dates.get(id);
  return date !== undefined && hasUpdate(id, date);
}

// Une tentative par guide et par version distante : un échec, ou un détail dont la date reste
// antérieure à celle de la liste, ne relance pas la mise à jour en boucle.
const attempted = new Set<string>();
let updates: Promise<void> = Promise.resolve();

/**
 * Met à jour, l'un après l'autre, les guides téléchargés dont la version distante est plus
 * récente. Fenêtre principale seulement, si le réglage est actif. Un échec est silencieux : la
 * pastille « MàJ » reste affichée.
 */
export function autoUpdateGuides(): void {
  if (!isMainWindow()) return;
  updates = updates.then(async () => {
    for (const { id } of guides.cached) {
      if (!settings().autoUpdateGuides) return;
      const date = remote.dates.get(id);
      const key = `${id}@${date}`;
      if (date === undefined || attempted.has(key) || !hasUpdate(id, date)) continue;
      attempted.add(key);
      await updateGuide(id).catch(report(`Mise à jour automatique du guide ${id}`));
    }
  });
}

/** Charge les listes utiles aux guides téléchargés, puis applique les mises à jour. */
export function checkGuideUpdates(): void {
  for (const status of cachedStatuses()) void loadStatus(status);
  autoUpdateGuides();
}
