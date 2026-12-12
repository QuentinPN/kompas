import { fold } from './library';
import { cleanProfileName, isRecord } from './storage/profiles';
import type { GuideProgress, Profile } from './types';

// Import depuis Ganymède (lecture seule de son `conf.json`). Logique pure : lecture défensive du
// fichier, identifiants des guides téléchargés, fusion avec les profils Kompas.

/** Progression d'un guide dans Ganymède ; `updatedAt` à `null` quand Ganymède ne l'a pas daté. */
export type ImportedProgress = {
  currentStep: number;
  checked: Record<number, number[]>;
  updatedAt: string | null;
};

export type ImportedProfile = { name: string; progress: Record<number, ImportedProgress> };

export type ImportSummaryEntry = {
  profileId: string;
  name: string;
  /** `new` : profil créé par l'import ; `merged` : profil Kompas existant du même nom. */
  status: 'new' | 'merged';
  /** Guides en cours dans Ganymède pour ce profil. */
  guides: number;
  /** Guides dont la progression vient de Ganymède (absente ou plus ancienne dans Kompas). */
  taken: number;
};

export type ImportSummary = { profiles: ImportSummaryEntry[] };

/**
 * Date d'une progression non datée par Ganymède une fois reprise : la plus ancienne possible, pour
 * qu'elle ne passe jamais devant une progression réellement datée.
 */
const UNDATED = new Date(0).toISOString();

// Bornes de lecture d'un `conf.json` non fiable : hors bornes, l'élément est ignoré (jamais ramené).
const MAX_STEP = 9999;
const MAX_CHECKBOX = 999;
const MAX_CHECKBOXES_PER_STEP = 200;
const MAX_GUIDES_PER_PROFILE = 2000;
const MAX_PROFILES = 50;

const isIndex = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const isBoundedIndex =
  (max: number) =>
  (v: unknown): v is number =>
    isIndex(v) && v <= max;
const isStep = isBoundedIndex(MAX_STEP);
const isCheckbox = isBoundedIndex(MAX_CHECKBOX);
const isGuideId = (v: unknown): v is number => isIndex(v) && v > 0;

function parseDate(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const at = Date.parse(v);
  return Number.isNaN(at) ? null : new Date(at).toISOString();
}

/** `{ "<index>": { checkboxes: number[] } }` → `{ index: cases cochées triées }`. */
function parseSteps(raw: unknown): Record<number, number[]> {
  const checked: Record<number, number[]> = {};
  if (!isRecord(raw)) return checked;
  for (const [key, step] of Object.entries(raw)) {
    if (!/^\d+$/.test(key) || !isStep(Number(key))) continue;
    if (!isRecord(step) || !Array.isArray(step.checkboxes)) continue;
    const boxes = [...new Set(step.checkboxes.filter(isCheckbox))]
      .sort((a, b) => a - b)
      .slice(0, MAX_CHECKBOXES_PER_STEP);
    if (boxes.length > 0) checked[Number(key)] = boxes;
  }
  return checked;
}

const timeOf = (updatedAt: string | null) =>
  updatedAt === null ? -Infinity : Date.parse(updatedAt);

function parseProgresses(raw: unknown): Record<number, ImportedProgress> {
  const progress: Record<number, ImportedProgress> = {};
  if (!Array.isArray(raw)) return progress;
  for (const item of raw.slice(0, MAX_GUIDES_PER_PROFILE)) {
    if (!isRecord(item) || !isGuideId(item.id) || !isStep(item.currentStep)) continue;
    const entry: ImportedProgress = {
      currentStep: item.currentStep,
      checked: parseSteps(item.steps),
      updatedAt: parseDate(item.updatedAt),
    };
    // Même guide listé deux fois : la progression la plus récente l'emporte.
    const known = progress[item.id];
    if (!known || timeOf(entry.updatedAt) > timeOf(known.updatedAt)) progress[item.id] = entry;
  }
  return progress;
}

/** Profils du `conf.json` de Ganymède. Toute entrée mal formée est ignorée. */
export function parseGanymedeConf(raw: unknown): ImportedProfile[] {
  if (!isRecord(raw) || !Array.isArray(raw.profiles)) return [];
  const profiles: ImportedProfile[] = [];
  for (const item of raw.profiles.slice(0, MAX_PROFILES)) {
    if (!isRecord(item) || typeof item.name !== 'string') continue;
    const name = cleanProfileName(item.name);
    if (name) profiles.push({ name, progress: parseProgresses(item.progresses) });
  }
  return profiles;
}

/** Identifiants des guides d'après les noms de fichiers `<id>.json` (séparateurs `/` ou `\`). */
export function guideIdsFromPaths(paths: readonly string[]): number[] {
  const ids = new Set<number>();
  for (const path of paths) {
    const match = /^(\d+)\.json$/i.exec(path.split(/[\\/]/).pop() ?? '');
    const id = match ? Number(match[1]) : NaN;
    if (isGuideId(id)) ids.add(id);
  }
  return [...ids].sort((a, b) => a - b);
}

/** Les noms se valent sans casse, accents ni espaces autour. */
const nameKey = (name: string) => fold(cleanProfileName(name));

/** Vrai si la progression Ganymède remplace celle de Kompas (absente, ou strictement plus récente). */
function takes(kompas: GuideProgress | undefined, imported: ImportedProgress): boolean {
  if (!kompas) return true;
  if (imported.updatedAt === null) return false;
  const known = Date.parse(kompas.updatedAt);
  return Number.isNaN(known) || Date.parse(imported.updatedAt) > known;
}

/**
 * Fusionne les profils Ganymède dans ceux de Kompas. Un profil du même nom (sans casse, accents ni
 * espaces autour) reçoit, guide par guide, la progression la plus récente ; une progression non
 * datée par Ganymède ne remplace jamais celle de Kompas. Les autres profils sont ajoutés avec un
 * nouvel identifiant tiré de `now`. Aucune donnée Kompas n'est supprimée, et un second import
 * identique ne change rien : `profiles` est alors le tableau `kompas` lui-même.
 */
export function mergeProfiles(
  kompas: Profile[],
  imported: readonly ImportedProfile[],
  now: Date,
): { profiles: Profile[]; summary: ImportSummary } {
  const profiles = [...kompas];
  const usedIds = new Set(kompas.map((p) => p.id));
  const created = new Set<string>();
  // Par profil cible : guides vus et guides repris (deux profils Ganymède peuvent viser le même).
  const entries = new Map<
    string,
    { status: 'new' | 'merged'; guides: Set<number>; taken: Set<number> }
  >();
  let changed = false;
  let seq = 0;

  const newId = () => {
    let id: string;
    do id = `g${now.getTime().toString(36)}${(seq++).toString(36)}`;
    while (usedIds.has(id));
    usedIds.add(id);
    return id;
  };

  for (const source of imported) {
    const name = cleanProfileName(source.name);
    if (!name) continue;
    let index = profiles.findIndex((p) => nameKey(p.name) === nameKey(name));
    if (index < 0) {
      const id = newId();
      created.add(id);
      profiles.push({ id, name, progress: {} });
      index = profiles.length - 1;
      changed = true;
    }
    const target = profiles[index] as Profile;
    const entry = entries.get(target.id) ?? {
      status: created.has(target.id) ? 'new' : 'merged',
      guides: new Set(),
      taken: new Set(),
    };
    entries.set(target.id, entry);

    let progress = target.progress;
    for (const [key, incoming] of Object.entries(source.progress)) {
      const guideId = Number(key);
      entry.guides.add(guideId);
      if (!takes(progress[guideId], incoming)) continue;
      entry.taken.add(guideId);
      progress = {
        ...progress,
        [guideId]: {
          currentStep: incoming.currentStep,
          checked: incoming.checked,
          updatedAt: incoming.updatedAt ?? UNDATED,
        },
      };
    }
    if (progress !== target.progress) {
      profiles[index] = { ...target, progress };
      changed = true;
    }
  }

  const summary = [...entries].map(([profileId, entry]): ImportSummaryEntry => ({
    profileId,
    name: (profiles.find((p) => p.id === profileId) as Profile).name,
    status: entry.status,
    guides: entry.guides.size,
    taken: entry.taken.size,
  }));
  return { profiles: changed ? profiles : kompas, summary: { profiles: summary } };
}
