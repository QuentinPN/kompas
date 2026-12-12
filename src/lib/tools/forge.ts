import { fold } from '../library';
import { formatEffectText } from './effect_text';
import forgeData from './forge_data.json';
import type { Bucket, ForgeTable, ForgeTableExo, ForgeTableStat, RuneSize } from './forge_types';

// Forgemagie : chances d'une rune et reliquat, d'après le modèle d'Assistant Forge (v129,
// © 2026 SiclUve, licence MIT, voir LICENSES/assistant-forge.txt) :
// - forge/modele_rune.py : l'issue (succès critique, neutre, échec critique) dépend seulement de
//   la position de la ligne par rapport à son maximum (cases CASES) ; le poids de la rune n'y
//   change rien. Ce sont des estimations tirées de passes observées, pas les vraies formules.
// - forge/engine.py : reliquat après = max(0, reliquat − poids de la rune + poids perdu) pour un
//   neutre ou un échec ; un critique ne change pas le reliquat.
// - data/stats.json : poids par point, over maximal, exos (succès critique à 1 % pour PA, PM, PO
//   et invocations), plafond exo + over à 101 de poids.
// Les objets, lignes et runes viennent de `forge.json` (voir scripts/data/forge.ts).

export type Outcome = 'sc' | 'sn' | 'ec';
export type Odds = Record<Outcome, number>;

export type ForgeNames = { fr: string; en: string; es: string; pt: string };
export type ForgeItem = {
  id: number;
  names: ForgeNames;
  level: number;
  icon: number;
  lines: { c: number; min: number; max: number }[];
};
export type ForgeRune = { id: number; name: string; c: number; bonus: number; size: RuneSize };
export type ForgeData = { items: ForgeItem[]; runes: ForgeRune[]; labels: Map<number, string> };

/** Ligne en cours de forge. `max` : `null` pour une exo ; `value` : `null` tant qu'elle n'est pas saisie. */
export type WorkLine = {
  c: number;
  min: number | null;
  max: number | null;
  value: number | null;
  exo: boolean;
};

const table = forgeData as ForgeTable;
const CASES = table.cases;
const OVER_WEIGHT_CAP = table.overWeightCap;
const STATS = new Map<number, ForgeTableStat>(
  table.stats.flatMap((s) => s.c.map((c) => [c, s] as const)),
);
const EXO_CHOICES: readonly ForgeTableExo[] = table.exo;

/** Borne des saisies : au-delà, une valeur est absurde pour un objet (et les calculs restent finis). */
const INPUT_LIMIT = 100_000;

/** Saisie ramenée entre −100 000 et 100 000 ; 0 si elle n'est pas un nombre fini. */
export const clampInput = (x: number): number =>
  Number.isFinite(x) ? Math.min(INPUT_LIMIT, Math.max(-INPUT_LIMIT, x)) : 0;

/** Arrondi au centième : les poids 0,1 / 0,2 / 0,25 ne tombent pas juste en virgule flottante. */
const round2 = (x: number): number => Math.round(clampInput(x) * 100) / 100;

const pointWeight = (c: number): number | null => STATS.get(c)?.weight ?? null;

/** Poids d'une rune : bonus × poids d'un point de sa caractéristique. */
export const runeWeight = (c: number, bonus: number): number | null => {
  const w = pointWeight(c);
  return w === null ? null : round2(bonus * w);
};

/** Case du modèle (`case()` de modele_rune.py). */
function bucket(value: number, bonus: number, max: number | null): Bucket {
  if (max === null || max <= 0) return 'sans_max';
  if (value >= max || value + bonus > max) return 'depasse';
  const f = Math.max(0, value) / max;
  return f < 0.8 ? 'f<80' : f < 0.95 ? 'f80-95' : 'f>=95';
}

/**
 * Chances d'une rune de bonus `bonus` sur la ligne. Exo à chance documentée (PA, PM, PO,
 * invocations) : succès critique seulement, sinon échec ; sans chance documentée, la case
 * « sans max » du modèle.
 */
export function runeOdds(line: WorkLine, bonus: number): { bucket: Bucket; odds: Odds } {
  const b = bucket(line.value ?? 0, bonus, line.exo ? null : line.max);
  const chanceSc = line.exo ? exoChance(line.c) : null;
  if (chanceSc !== null) return { bucket: b, odds: { sc: chanceSc, sn: 0, ec: 1 - chanceSc } };
  const [sc, sn, ec] = CASES[b];
  return { bucket: b, odds: { sc, sn, ec } };
}

const exoChance = (c: number): number | null =>
  EXO_CHOICES.find((e) => e.c === c)?.chanceSc ?? null;

/** Exo sans chance de succès critique documentée : l'estimation est générale. */
const exoChanceUnknown = (line: WorkLine): boolean => line.exo && exoChance(line.c) === null;

/** Pourcentages entiers dont la somme fait 100 (plus forts restes). */
export function toPercents(odds: Odds): Odds {
  const keys: Outcome[] = ['sc', 'sn', 'ec'];
  const raw = keys.map((k) => odds[k] * 100);
  const floors = raw.map(Math.floor);
  let rest = 100 - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac);
  for (const { i } of order) {
    if (rest <= 0) break;
    floors[i] = (floors[i] ?? 0) + 1;
    rest--;
  }
  return { sc: floors[0] ?? 0, sn: floors[1] ?? 0, ec: floors[2] ?? 0 };
}

/** Remplissage de la ligne en pourcentage de son maximum, `null` sans maximum positif. */
export const fillPercent = (value: number, max: number | null): number | null =>
  max === null || max <= 0 ? null : Math.round((Math.max(0, value) / max) * 100);

/**
 * Reliquat après un neutre ou un échec : de `reliquat − poids` (rien perdu sur les lignes) à
 * `reliquat` (perte égale au poids de la rune), jamais sous 0.
 */
export const reliquatAfterFailure = (
  reliquat: number,
  weight: number,
): { min: number; max: number } => ({
  min: round2(Math.max(0, reliquat - weight)),
  max: round2(Math.max(0, reliquat)),
});

/** Poids de l'over : points au-dessus du maximum × poids du point, lignes du jet seulement. */
function overWeight(lines: readonly WorkLine[]): number {
  let total = 0;
  for (const l of lines) {
    const w = pointWeight(l.c);
    if (w === null || l.exo || l.max === null || l.max <= 0 || l.value === null) continue;
    if (l.value > l.max) total += (l.value - l.max) * w;
  }
  return round2(total);
}

/** Poids des exos posées. */
function exoWeight(lines: readonly WorkLine[]): number {
  let total = 0;
  for (const l of lines) {
    const w = pointWeight(l.c);
    if (w !== null && l.exo && l.value !== null && l.value > 0) total += l.value * w;
  }
  return round2(total);
}

/** Puits disponible : reliquat + poids de l'over. */
export const availablePool = (reliquat: number, lines: readonly WorkLine[]): number =>
  round2(reliquat + overWeight(lines));

export type ForgeWarning =
  /** La ligne dépasserait l'over maximal de sa caractéristique. */
  | { kind: 'overStat'; overMax: number }
  /** Exo + over dépasseraient le plafond de poids. */
  | { kind: 'overCap'; weight: number; cap: number }
  /** Reliquat + over ne couvrent pas la rune : un neutre ou un échec fera baisser des lignes du jet. */
  | { kind: 'linesAtRisk'; missing: number }
  /** Exo sans chance documentée. */
  | { kind: 'exoUnknown' };

/** Avertissements pour la rune `bonus` posée sur la ligne `index`, si elle passe. */
export function runeWarnings(
  lines: readonly WorkLine[],
  index: number,
  bonus: number,
  reliquat: number,
): ForgeWarning[] {
  const line = lines[index];
  if (!line) return [];
  const warnings: ForgeWarning[] = [];
  const stat = STATS.get(line.c);
  const after = (line.value ?? 0) + bonus;
  if (stat && !line.exo && line.max !== null && line.max > 0 && after - line.max > stat.overMax) {
    warnings.push({ kind: 'overStat', overMax: stat.overMax });
  }
  const projected = lines.map((l, i) => (i === index ? { ...l, value: after } : l));
  const capped = round2(overWeight(projected) + exoWeight(projected));
  if (capped > OVER_WEIGHT_CAP) {
    warnings.push({ kind: 'overCap', weight: capped, cap: OVER_WEIGHT_CAP });
  }
  const weight = runeWeight(line.c, bonus);
  const pool = availablePool(reliquat, lines);
  if (weight !== null && pool < weight) {
    warnings.push({ kind: 'linesAtRisk', missing: round2(weight - pool) });
  }
  if (exoChanceUnknown(line)) warnings.push({ kind: 'exoUnknown' });
  return warnings;
}

/**
 * Issue `outcome` appliquée : critique et neutre montent la ligne ; après un neutre ou un échec,
 * reliquat = max(0, reliquat − poids de la rune + poids perdu) (engine.py), le poids perdu sur
 * les autres lignes étant compté 0. `estimate` : le reliquat ne couvrait pas la rune, des lignes
 * (l'over d'abord) ont baissé sans être comptées ; à corriger à la main.
 */
export function applyOutcome(
  lines: readonly WorkLine[],
  index: number,
  bonus: number,
  reliquat: number,
  outcome: Outcome,
): { lines: WorkLine[]; reliquat: number; estimate: boolean } | null {
  const line = lines[index];
  const weight = line ? runeWeight(line.c, bonus) : null;
  if (!line || weight === null) return null;
  const rises = outcome !== 'ec';
  return {
    lines: lines.map((l, i) =>
      i === index && rises ? { ...l, value: clampInput((l.value ?? 0) + bonus) } : l,
    ),
    reliquat: outcome === 'sc' ? round2(reliquat) : round2(Math.max(0, reliquat - weight)),
    estimate: outcome !== 'sc' && reliquat < weight,
  };
}

/** Lignes de départ d'un objet, valeurs à saisir. */
export const workLines = (item: ForgeItem): WorkLine[] =>
  item.lines.map((l) => ({ ...l, value: null, exo: false }));

/** Exos qu'on peut ajouter : celles dont l'objet n'a pas déjà la caractéristique. */
export const exoChoices = (lines: readonly WorkLine[]): number[] =>
  EXO_CHOICES.map((e) => e.c).filter((c) => !lines.some((l) => l.c === c));

// --- Lecture de forge.json ---------------------------------------------------------------------

type Raw = Record<string, unknown>;
const isRecord = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

function toNames(raw: unknown): ForgeNames | null {
  if (!isRecord(raw)) return null;
  const names = { fr: str(raw.fr), en: str(raw.en), es: str(raw.es), pt: str(raw.pt) };
  return names.fr === '' ? null : names;
}

function toItem(raw: unknown): ForgeItem | null {
  if (!isRecord(raw) || !isInt(raw.id) || !Array.isArray(raw.lines)) return null;
  const names = toNames(raw.n);
  if (!names) return null;
  const lines = raw.lines.flatMap((l: unknown) => {
    if (!Array.isArray(l) || l.length !== 3 || !l.every(isInt)) return [];
    const [c, min, max] = l as [number, number, number];
    return STATS.has(c) ? [{ c, min, max }] : [];
  });
  if (lines.length === 0) return null;
  return {
    id: raw.id,
    names,
    level: isInt(raw.level) ? raw.level : 0,
    icon: isInt(raw.icon) ? raw.icon : 0,
    lines,
  };
}

function toRune(raw: unknown): ForgeRune | null {
  if (!isRecord(raw) || !isInt(raw.id) || !isInt(raw.c) || !isInt(raw.bonus)) return null;
  const name = toNames(raw.n)?.fr;
  const size = raw.size === 'pa' || raw.size === 'ra' ? raw.size : 'ba';
  if (!name || raw.bonus <= 0 || !STATS.has(raw.c)) return null;
  return { id: raw.id, name, c: raw.c, bonus: raw.bonus, size };
}

/** Libellé d'une caractéristique depuis son modèle d'effet (« #1{{~1~2 à }}#2 Force » → « Force »). */
const statLabel = (template: string): string =>
  formatEffectText(template, [2]).replace(/^-?\d+\s*/, '');

/** Contenu de `forge.json` ; une entrée invalide ou hors de la table du modèle est écartée. */
export function toForgeData(file: unknown): ForgeData {
  const f = isRecord(file) ? file : {};
  const items = (Array.isArray(f.items) ? f.items : [])
    .map(toItem)
    .filter((i): i is ForgeItem => i !== null)
    .sort((a, b) => a.names.fr.localeCompare(b.names.fr, 'fr'));
  const runes = (Array.isArray(f.runes) ? f.runes : [])
    .map(toRune)
    .filter((r): r is ForgeRune => r !== null)
    .sort((a, b) => a.bonus - b.bonus);
  const labels = new Map<number, string>();
  for (const s of Array.isArray(f.stats) ? f.stats : []) {
    if (!isRecord(s) || !isInt(s.c) || !isRecord(s.n)) continue;
    const label = statLabel(str(s.n.fr));
    if (label !== '') labels.set(s.c, label);
  }
  return { items, runes, labels };
}

/** Objets dont un nom (fr, en, es ou pt) contient `query`, sans accents ni casse. */
export function searchItems(
  items: readonly ForgeItem[],
  query: string,
  limit: number,
): ForgeItem[] {
  const needle = fold(query.trim());
  if (needle === '') return [];
  const found: ForgeItem[] = [];
  for (const item of items) {
    const { fr, en, es, pt } = item.names;
    if ([fr, en, es, pt].some((n) => fold(n).includes(needle))) found.push(item);
    if (found.length >= limit) break;
  }
  return found;
}
