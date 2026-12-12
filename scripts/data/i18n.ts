import { num } from './unity.ts';

// Textes du jeu : les dumps ne portent que des ids (`nameId`), résolus par `<lang>.json`
// (`{ entries: { "<id>": "texte" } }`, ~30 Mo par langue). Les sorties sont d'abord construites
// avec des marqueurs `{ $t: id }`, puis chaque langue est lue à son tour et seuls les ids utilisés
// sont gardés.

export const LANGS = ['fr', 'en', 'es', 'pt'] as const;
/** Le lexique traduit aussi vers l'allemand. */
export const LEXICON_LANGS = [...LANGS, 'de'] as const;
export type Lang = (typeof LEXICON_LANGS)[number];

export type TextRef = { $t: number; $de?: true };
export type Names = Partial<Record<Lang, string>>;

/** Marqueur de texte, `null` pour un id absent (0 ou négatif). */
export function text(id: unknown, withGerman = false): TextRef | null {
  const n = num(id);
  if (n <= 0) return null;
  return withGerman ? { $t: n, $de: true } : { $t: n };
}

const isRef = (v: unknown): v is TextRef =>
  typeof v === 'object' && v !== null && typeof (v as TextRef).$t === 'number';

/** Ids de texte cités par `value`, à toute profondeur. */
export function textIds(value: unknown, into = new Set<number>()): Set<number> {
  if (isRef(value)) into.add(value.$t);
  else if (Array.isArray(value)) for (const v of value) textIds(v, into);
  else if (typeof value === 'object' && value !== null)
    for (const v of Object.values(value)) textIds(v, into);
  return into;
}

/** Textes d'une langue réduits aux ids voulus. */
export function pickEntries(file: unknown, ids: ReadonlySet<number>): Map<number, string> {
  const entries = (file as { entries?: Record<string, unknown> } | null)?.entries;
  if (typeof entries !== 'object' || entries === null)
    throw new Error('Not a lang file: no entries');
  const picked = new Map<number, string>();
  for (const id of ids) {
    const v = entries[String(id)];
    if (typeof v === 'string') picked.set(id, v);
  }
  return picked;
}

/**
 * Remplace chaque marqueur par ses traductions (`fr`/`en`/`es`/`pt`, plus `de` si demandé). Un
 * texte manquant dans une langue y vaut `""`.
 */
export function resolveTexts(
  value: unknown,
  texts: ReadonlyMap<Lang, ReadonlyMap<number, string>>,
): unknown {
  if (isRef(value)) {
    const names: Names = {};
    for (const lang of value.$de ? LEXICON_LANGS : LANGS) {
      names[lang] = texts.get(lang)?.get(value.$t) ?? '';
    }
    return names;
  }
  if (Array.isArray(value)) return value.map((v) => resolveTexts(v, texts));
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveTexts(v, texts)]));
  }
  return value;
}
