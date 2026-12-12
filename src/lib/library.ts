import type { GuideProgress, Profile } from './types';

// Logique pure de la bibliothèque : filtre de la liste et guide à reprendre.

/** Minuscules sans accents : « Émeraude » et « emeraude » se valent. */
export const fold = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Entrées dont le nom contient `query`, sans accents ni casse (toutes si `query` est vide). */
export function filterByName<T extends { name: string }>(list: readonly T[], query: string): T[] {
  const needle = fold(query.trim());
  return needle === '' ? [...list] : list.filter((item) => fold(item.name).includes(needle));
}

type Filterable = { name: string; lang: string; author?: string | null };

/**
 * Garde les guides dont le nom ou l'auteur contient `query` (sans accents ni casse) et dont la
 * langue est `lang` (vide = toutes ; un guide sans langue connue reste affiché).
 */
export function filterGuides<T extends Filterable>(
  list: readonly T[],
  { query, lang }: { query: string; lang: string },
): T[] {
  const needle = fold(query.trim());
  const wanted = lang.trim().toLowerCase();
  return list.filter((guide) => {
    if (wanted !== '' && guide.lang !== '' && guide.lang.toLowerCase() !== wanted) return false;
    if (needle === '') return true;
    return fold(guide.name).includes(needle) || fold(guide.author ?? '').includes(needle);
  });
}

/**
 * Guide à reprendre : parmi les guides téléchargés, celui dont la progression du profil a été
 * modifiée le plus récemment.
 */
export function continueEntry<G extends { id: number }>(
  profile: Pick<Profile, 'progress'>,
  cached: readonly G[],
): { guide: G; progress: GuideProgress } | null {
  let best: { guide: G; progress: GuideProgress; at: number } | null = null;
  for (const guide of cached) {
    const progress = profile.progress[guide.id];
    if (!progress) continue;
    const parsed = Date.parse(progress.updatedAt);
    const at = Number.isNaN(parsed) ? -Infinity : parsed;
    if (!best || at > best.at) best = { guide, progress, at };
  }
  return best && { guide: best.guide, progress: best.progress };
}

/** Guides téléchargés ouverts avec ce profil (il a une progression pour eux). */
export function profileGuides<G extends { id: number }>(
  cached: readonly G[],
  profile: Pick<Profile, 'progress'>,
): G[] {
  return cached.filter((guide) => profile.progress[guide.id] !== undefined);
}

export type GuideStatus = 'not_started' | 'in_progress' | 'done';
export type StatusFilter = 'all' | 'in_progress' | 'done';

/**
 * Avancement d'un guide de `stepCount` étapes : terminé quand la dernière étape est atteinte,
 * en cours dès qu'une progression existe, pas commencé sinon.
 */
export function guideStatus(
  progress: Pick<GuideProgress, 'currentStep'> | undefined,
  stepCount: number,
): GuideStatus {
  if (!progress) return 'not_started';
  return stepCount > 0 && progress.currentStep >= stepCount - 1 ? 'done' : 'in_progress';
}

/** Garde les guides dont l'avancement correspond au filtre (`all` : tous). */
export function filterByStatus<G extends { id: number }>(
  list: readonly G[],
  filter: StatusFilter,
  profile: Pick<Profile, 'progress'>,
  stepCounts: ReadonlyMap<number, number>,
): G[] {
  if (filter === 'all') return [...list];
  return list.filter(
    (guide) => guideStatus(profile.progress[guide.id], stepCounts.get(guide.id) ?? 0) === filter,
  );
}

/** Dégradé stable dérivé de l'identifiant, pour les guides sans image. */
export function avatarGradient(id: number): string {
  const hue = Math.abs(Math.trunc(id) * 47) % 360;
  return `linear-gradient(135deg, hsl(${hue} 70% 55%), hsl(${(hue + 50) % 360} 70% 50%))`;
}

/** Étape affichée (1-based) et part parcourue d'un guide de `total` étapes ; `null` sans étapes. */
export function stepProgress(
  currentStep: number,
  total: number,
): { step: number; percent: number } | null {
  if (total <= 0) return null;
  const step = Math.min(Math.max(Math.trunc(currentStep), 0), total - 1) + 1;
  return { step, percent: Math.round((step / total) * 100) };
}
