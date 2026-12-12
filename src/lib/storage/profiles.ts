import type { GuideProgress, PlayerStats, Profile } from '../types';
import type { KvStore } from '../platform/store';

const KEY = 'profiles';

export const DEFAULT_PROFILE_ID = 'default';

const defaultProfile = (): Profile => ({ id: DEFAULT_PROFILE_ID, name: 'Principal', progress: {} });

const MAX_PROFILE_NAME = 40;

/** Nom de profil tel qu'il est enregistré : sans espaces autour, 40 caractères au plus. */
export const cleanProfileName = (name: string) => name.trim().slice(0, MAX_PROFILE_NAME);

export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isProfile = (v: unknown): v is Profile =>
  isRecord(v) && typeof v.id === 'string' && typeof v.name === 'string' && isRecord(v.progress);

export function getProgress(profile: Profile, guideId: number): GuideProgress | undefined {
  return profile.progress[guideId];
}

function withProgress(profile: Profile, guideId: number, progress: GuideProgress): Profile {
  return { ...profile, progress: { ...profile.progress, [guideId]: progress } };
}

/** Rattache un guide au profil (étape 0, rien coché) s'il n'y a pas déjà de progression. */
export function startGuide(profile: Profile, guideId: number, now: Date = new Date()): Profile {
  if (getProgress(profile, guideId)) return profile;
  return withProgress(profile, guideId, {
    currentStep: 0,
    checked: {},
    updatedAt: now.toISOString(),
  });
}

/** Retire un guide du profil : sa progression est effacée. */
export function removeGuide(profile: Profile, guideId: number): Profile {
  if (!getProgress(profile, guideId)) return profile;
  const { [guideId]: _removed, ...progress } = profile.progress;
  return { ...profile, progress };
}

/** Fixe l'étape courante d'un guide, bornée à `[0, stepCount - 1]`. Ne modifie pas `profile`. */
export function setCurrentStep(
  profile: Profile,
  guideId: number,
  step: number,
  stepCount: number,
  now: Date = new Date(),
): Profile {
  const max = Math.max(stepCount - 1, 0);
  const clamped = Number.isFinite(step) ? Math.min(Math.max(Math.trunc(step), 0), max) : 0;
  const previous = getProgress(profile, guideId);
  return withProgress(profile, guideId, {
    currentStep: clamped,
    checked: previous?.checked ?? {},
    updatedAt: now.toISOString(),
  });
}

/**
 * Coche ou décoche la case `index` (ordre DOM) de l'étape `stepIndex`. Idempotent : fixer deux
 * fois la même valeur donne le même état. Ne modifie pas `profile`.
 */
export function setChecked(
  profile: Profile,
  guideId: number,
  stepIndex: number,
  index: number,
  value: boolean,
  now: Date = new Date(),
): Profile {
  const previous = getProgress(profile, guideId);
  const others = (previous?.checked[stepIndex] ?? []).filter((i) => i !== index);
  const next = value ? [...others, index].sort((a, b) => a - b) : others;
  return withProgress(profile, guideId, {
    currentStep: previous?.currentStep ?? 0,
    checked: { ...previous?.checked, [stepIndex]: next },
    updatedAt: now.toISOString(),
  });
}

const STAT_KEYS = ['fuite', 'retraitPA', 'retraitPM'] as const satisfies (keyof PlayerStats)[];

/** Valeur de stat enregistrable : entier ≥ 0, ou `null` si `v` n'est pas un nombre fini. */
const statValue = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(Math.trunc(v), 0) : null;

/** Stats du profil ; un champ absent (profil d'avant l'outil Boss) ou invalide vaut 0. */
export function playerStats(profile: Profile): PlayerStats {
  const raw: Record<string, unknown> = isRecord(profile.stats) ? profile.stats : {};
  const stats = { fuite: 0, retraitPA: 0, retraitPM: 0 };
  for (const key of STAT_KEYS) stats[key] = statValue(raw[key]) ?? 0;
  return stats;
}

/**
 * Remplace les stats données par `patch` (entiers ≥ 0, valeurs non finies ignorées). Ne modifie
 * pas `profile` et le renvoie lui-même si rien ne change.
 */
export function setPlayerStats(profile: Profile, patch: Partial<PlayerStats>): Profile {
  const current = playerStats(profile);
  const stats = { ...current };
  for (const key of STAT_KEYS) stats[key] = statValue(patch[key]) ?? current[key];
  const unchanged = profile.stats !== undefined && STAT_KEYS.every((k) => stats[k] === current[k]);
  return unchanged ? profile : { ...profile, stats };
}

/** Cases du Tour du Monde fixées à la main pour une liste ; les valeurs non booléennes sont ignorées. */
export function checklistOverrides(profile: Profile, listId: string): Record<string, boolean> {
  const lists: Record<string, unknown> = isRecord(profile.checklists) ? profile.checklists : {};
  const raw = lists[listId];
  if (!isRecord(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw).filter(
      (entry): entry is [string, boolean] => typeof entry[1] === 'boolean',
    ),
  );
}

/**
 * Coche (`true`) ou décoche (`false`) à la main une ligne du Tour du Monde ; `null` rend la ligne à
 * la coche déduite des guides. Ne modifie pas `profile` et le renvoie lui-même si rien ne change.
 */
export function setChecklistOverride(
  profile: Profile,
  listId: string,
  key: string,
  value: boolean | null,
): Profile {
  const current = checklistOverrides(profile, listId);
  if ((current[key] ?? null) === value) return profile;
  const { [key]: _old, ...others } = current;
  const next = value === null ? others : { ...others, [key]: value };
  const lists = isRecord(profile.checklists) ? profile.checklists : {};
  return { ...profile, checklists: { ...lists, [listId]: next } };
}

export async function loadProfiles(store: KvStore): Promise<Profile[]> {
  const raw = await store.get<unknown>(KEY);
  const profiles = Array.isArray(raw) ? raw.filter(isProfile) : [];
  return profiles.length > 0 ? profiles : [defaultProfile()];
}

export async function saveProfiles(store: KvStore, profiles: Profile[]): Promise<void> {
  await store.set(KEY, profiles);
}
