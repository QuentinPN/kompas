import { filterByName } from '../library';
import memosFile from './boss_memos.json';

// Boss, archimonstres et monstres à mémo du jeu de données (`bosses.json`, voir
// scripts/data/bosses.ts), réduits aux champs de la fiche Boss.

export const GRADE_FIELDS = [
  'level',
  'lifePoints',
  'actionPoints',
  'movementPoints',
  'agility',
  'wisdom',
  'tackleBonus',
  'tackleEvade',
  'paLostDodge',
  'mpLostDodge',
  'reductionNeutral',
  'reductionEarth',
  'reductionFire',
  'reductionWater',
  'reductionAir',
] as const;

export type GradeField = (typeof GRADE_FIELDS)[number];

/** Un champ absent vaut `null` (affiché « — »), jamais 0. */
export type BossGrade = { grade: number } & Record<GradeField, number | null>;

/**
 * Boss de donjon ou de monde, archimonstre, ou autre monstre qui a un mémo (quête, avis de
 * recherche…).
 */
export type BossKind = 'boss' | 'archmonster' | 'other';

export const BOSS_KINDS: readonly BossKind[] = ['boss', 'archmonster', 'other'];

/** `img` : chemin dans `images.tar`. */
export type Boss = {
  id: number;
  name: string;
  kind: BossKind;
  img: string | null;
  grades: BossGrade[];
};

type Raw = Record<string, unknown>;

const isRecord = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const numOrNull = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

function toGrade(raw: unknown): BossGrade | null {
  if (!isRecord(raw) || typeof raw.grade !== 'number') return null;
  const grade = { grade: raw.grade } as BossGrade;
  for (const field of GRADE_FIELDS) grade[field] = numOrNull(raw[field]);
  return grade;
}

function toBoss(raw: unknown): Boss | null {
  if (!isRecord(raw) || typeof raw.id !== 'number') return null;
  const name = isRecord(raw.n) ? raw.n.fr : null;
  if (typeof name !== 'string' || name === '') return null;
  const grades = (Array.isArray(raw.grades) ? raw.grades : [])
    .map(toGrade)
    .filter((g): g is BossGrade => g !== null)
    .sort((a, b) => a.grade - b.grade);
  if (grades.length === 0) return null;
  return {
    id: raw.id,
    name,
    kind: BOSS_KINDS.find((k) => k === raw.kind) ?? 'other',
    img: typeof raw.img === 'string' && raw.img !== '' ? raw.img : null,
    grades,
  };
}

/** Monstres de `bosses.json` (`{ bosses: [...] }`) triés par nom ; une entrée invalide est écartée. */
export function toBosses(file: unknown): Boss[] {
  const list = isRecord(file) && Array.isArray(file.bosses) ? file.bosses : [];
  return list
    .map(toBoss)
    .filter((b): b is Boss => b !== null)
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

/** Monstres de nature `kind` (tous si `null`) dont le nom contient `query`, sans accents ni casse. */
export function filterBosses(list: readonly Boss[], query: string, kind: BossKind | null): Boss[] {
  return filterByName(kind === null ? list : list.filter((b) => b.kind === kind), query);
}

/** Mécaniques d'un boss, une consigne (texte brut) par ligne ; chaque liste peut être vide. */
export type BossMemo = { tap: string[]; warn: string[]; forbid: string[] };

const MEMO_KINDS = ['tap', 'warn', 'forbid'] as const satisfies (keyof BossMemo)[];

const isLines = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((line) => typeof line === 'string');

/**
 * Mémos du fichier `{ source, memos: { "<monsterId>": { name, tap[], warn[], forbid[] } } }`,
 * par id de monstre. Une entrée mal formée (liste absente ou non textuelle, id non entier) ou sans
 * aucune consigne est écartée ; les lignes vides sont retirées.
 */
export function parseMemos(file: unknown): Map<number, BossMemo> {
  const parsed = new Map<number, BossMemo>();
  const memos = isRecord(file) && isRecord(file.memos) ? file.memos : {};
  for (const [key, raw] of Object.entries(memos)) {
    const id = Number(key);
    if (!Number.isInteger(id) || !isRecord(raw)) continue;
    if (!MEMO_KINDS.every((kind) => isLines(raw[kind]))) continue;
    const memo = { tap: [], warn: [], forbid: [] } as BossMemo;
    for (const kind of MEMO_KINDS) {
      memo[kind] = (raw[kind] as string[]).map((line) => line.trim()).filter((line) => line !== '');
    }
    if (MEMO_KINDS.some((kind) => memo[kind].length > 0)) parsed.set(id, memo);
  }
  return parsed;
}

const memos = parseMemos(memosFile);

/** Mécaniques du boss, ou `null` s'il n'y en a pas. */
export const bossMemo = (id: number): BossMemo | null => memos.get(id) ?? null;
