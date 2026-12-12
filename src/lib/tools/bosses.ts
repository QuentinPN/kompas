import { cachedQuery, dofusdbGetAll, PAGE_SIZE, type CacheOptions } from '../dofusdb';
import { fold } from '../library';
import type { HttpGetJson } from '../platform/http';
import memosFile from './boss_memos.json';

// Liste des boss (DofusDB `/monsters?isBoss=true`) réduite aux champs de la fiche Boss.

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

/** Un champ absent de DofusDB vaut `null` (affiché « — »), jamais 0. */
export type BossGrade = { grade: number } & Record<GradeField, number | null>;

export type Boss = { id: number; name: string; img: string | null; grades: BossGrade[] };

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
  const name = isRecord(raw.name) ? raw.name.fr : null;
  if (typeof name !== 'string' || name === '') return null;
  const grades = (Array.isArray(raw.grades) ? raw.grades : [])
    .map(toGrade)
    .filter((g): g is BossGrade => g !== null)
    .sort((a, b) => a.grade - b.grade);
  if (grades.length === 0) return null;
  return {
    id: raw.id,
    name,
    img: typeof raw.img === 'string' && raw.img !== '' ? raw.img : null,
    grades,
  };
}

const isGrade = (v: unknown): v is BossGrade =>
  isRecord(v) &&
  typeof v.grade === 'number' &&
  GRADE_FIELDS.every((f) => v[f] === null || typeof v[f] === 'number');

const isBoss = (v: unknown): v is Boss =>
  isRecord(v) &&
  typeof v.id === 'number' &&
  typeof v.name === 'string' &&
  (v.img === null || typeof v.img === 'string') &&
  Array.isArray(v.grades) &&
  v.grades.length > 0 &&
  v.grades.every(isGrade);

const isBossList = (v: unknown): v is Boss[] => Array.isArray(v) && v.every(isBoss);

// `img` n'est renvoyé que si `gfxId` est sélectionné (l'URL en est dérivée).
const SELECT = [
  'id',
  'name',
  'gfxId',
  'img',
  'grades.grade',
  ...GRADE_FIELDS.map((f) => `grades.${f}`),
];

/** Monstres qui ont un mémo, quelle que soit la forme du fichier (clés de `memos`). */
const MEMO_MONSTER_IDS = Object.keys(
  isRecord(memosFile) && isRecord(memosFile.memos) ? memosFile.memos : {},
)
  .map(Number)
  .filter(Number.isInteger);

/** Clé de cache liée aux ids des mémos : un mémo ajouté par une mise à jour invalide l'ancien cache. */
const CACHE_KEY = `bosses:v2:${[...MEMO_MONSTER_IDS]
  .sort((a, b) => a - b)
  .reduce((h, id) => (Math.imul(h, 31) + id) | 0, 7)
  .toString(36)}`;

async function fetchBosses(getJson?: HttpGetJson): Promise<Boss[]> {
  const bosses = await dofusdbGetAll(
    'monsters',
    { isBoss: 'true', $select: SELECT },
    toBoss,
    getJson,
  );
  // Monstres de quête et avis de recherche (Padgref…) : pas `isBoss`, mais ils ont un mémo.
  const seen = new Set(bosses.map((b) => b.id));
  const extra = MEMO_MONSTER_IDS.filter((id) => !seen.has(id));
  for (let i = 0; i < extra.length; i += PAGE_SIZE) {
    const ids = extra.slice(i, i + PAGE_SIZE);
    for (const boss of await dofusdbGetAll(
      'monsters',
      { 'id[$in]': ids, $select: SELECT },
      toBoss,
      getJson,
    )) {
      if (!seen.has(boss.id)) bosses.push(boss);
      seen.add(boss.id);
    }
  }
  return bosses.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

/**
 * Boss (`isBoss`) et monstres qui ont un mémo, triés par nom, depuis le cache `dofusdb.json`
 * (7 jours, relu en arrière-plan ensuite).
 */
export function loadBosses(
  options: CacheOptions<Boss[]> & { getJson?: HttpGetJson } = {},
): Promise<Boss[]> {
  const { getJson, ...cache } = options;
  return cachedQuery(
    { key: CACHE_KEY, isValid: isBossList, load: () => fetchBosses(getJson) },
    cache,
  );
}

/** Boss dont le nom contient `query`, sans accents ni casse. */
export function filterBosses(list: readonly Boss[], query: string): readonly Boss[] {
  const needle = fold(query.trim());
  return needle === '' ? list : list.filter((boss) => fold(boss.name).includes(needle));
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
