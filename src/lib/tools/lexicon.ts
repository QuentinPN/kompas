import { dofusdbGet, PAGE_SIZE, type Query } from '../dofusdb';
import { fold } from '../library';
import { createLru } from '../lru';
import type { HttpGetJson } from '../platform/http';
import type { Lang } from '../storage/settings';
import { stripNameMarkup } from './grimoire';

// Lexique : traduction des noms Dofus (FR / EN / ES / PT, DE en plus) par recherche côté serveur
// sur DofusDB, catégorie par catégorie. Deux opérateurs selon le service (relevés sur l'API) :
// `slug.<lang>[$search]` (sous-chaîne littérale du nom en minuscules sans accents) et, là où il
// est refusé, `<champ>.<lang>[$regex]` (sensible à la casse et aux accents, `$options` refusé).
// `/subareas` n'accepte aucun des deux : les sous-zones ne sont pas proposées.

export type LexiconNames = Record<Lang, string> & { de: string };

export type LexiconEntry = { id: number; names: LexiconNames; img: string | null };

export type CategoryId =
  | 'items'
  | 'monsters'
  | 'spells'
  | 'companions'
  | 'areas'
  | 'dungeons'
  | 'quests'
  | 'achievements'
  | 'breeds';

type Category = {
  id: CategoryId;
  path: string;
  /** Champ multilingue du nom. */
  field: 'name' | 'shortName';
  mode: 'slug' | 'regex';
  /** Champs dont DofusDB déduit `img` (sans eux, l'URL renvoyée est `…/undefined.png`). */
  imgFields: readonly string[];
};

/** Catégories interrogées, dans l'ordre d'affichage. */
export const CATEGORIES: readonly Category[] = [
  { id: 'items', path: 'items', field: 'name', mode: 'slug', imgFields: ['iconId'] },
  { id: 'monsters', path: 'monsters', field: 'name', mode: 'slug', imgFields: ['gfxId'] },
  { id: 'spells', path: 'spells', field: 'name', mode: 'regex', imgFields: ['iconId'] },
  { id: 'companions', path: 'companions', field: 'name', mode: 'regex', imgFields: [] },
  { id: 'areas', path: 'areas', field: 'name', mode: 'regex', imgFields: [] },
  { id: 'dungeons', path: 'dungeons', field: 'name', mode: 'slug', imgFields: [] },
  { id: 'quests', path: 'quests', field: 'name', mode: 'slug', imgFields: [] },
  { id: 'achievements', path: 'achievements', field: 'name', mode: 'slug', imgFields: ['iconId'] },
  { id: 'breeds', path: 'breeds', field: 'shortName', mode: 'regex', imgFields: [] },
];

export const MIN_QUERY_LENGTH = 2;
/** Résultats gardés par catégorie. */
export const MAX_PER_CATEGORY = 10;
/** Requêtes récentes gardées en mémoire. */
const CACHED_QUERIES = 100;

/** Forme comparable d'un nom ou d'une saisie : minuscules, sans accents ni ligatures. */
export const normalizeName = (text: string): string =>
  fold(text).replaceAll('œ', 'oe').replaceAll('æ', 'ae').replace(/\s+/g, ' ').trim();

const VARIANTS: Readonly<Record<string, string>> = {
  a: 'aàâäáãå',
  c: 'cç',
  e: 'eéèêë',
  i: 'iîïíì',
  n: 'nñ',
  o: 'oôöóòõ',
  u: 'uùûüú',
  y: 'yÿý',
};
const LIGATURES: Readonly<Record<string, string>> = { oe: 'œ', ae: 'æ' };

const letterClass = (c: string): string => {
  const variants = VARIANTS[c] ?? c;
  return `[${variants}${variants.toUpperCase()}]`;
};

/**
 * Motif `$regex` qui trouve `query` dans un nom quels que soient la casse, les accents et les
 * ligatures (« oeil » trouve « Œil »). Les classes portent les deux casses : le motif se lit de
 * la même façon côté serveur et en JavaScript.
 */
export function namePattern(query: string): string {
  const q = normalizeName(query);
  let pattern = '';
  for (let i = 0; i < q.length; i++) {
    const c = q[i] as string;
    const ligature = LIGATURES[q.slice(i, i + 2)];
    if (ligature) {
      pattern += `(?:${letterClass(c)}${letterClass(q[i + 1] as string)}|[${ligature}${ligature.toUpperCase()}])`;
      i++;
    } else if (/[a-z]/.test(c)) pattern += letterClass(c);
    else pattern += c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return pattern;
}

/**
 * Paramètres DofusDB d'une recherche de `query` (en `lang`) dans une catégorie : noms qui la
 * contiennent, ou seulement le nom exact si `exact`.
 */
export function categoryQuery(category: Category, lang: Lang, query: string, exact = false): Query {
  const filter =
    category.mode === 'slug'
      ? { [`slug.${lang}${exact ? '' : '[$search]'}`]: normalizeName(query) }
      : {
          [`${category.field}.${lang}[$regex]`]: exact
            ? `^${namePattern(query)}$`
            : namePattern(query),
        };
  return {
    ...filter,
    $limit: PAGE_SIZE,
    $select: ['id', category.field, ...category.imgFields],
  };
}

type Raw = Record<string, unknown>;
const isRecord = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === 'string' ? stripNameMarkup(v) : '');

function toEntry(raw: unknown, field: Category['field']): LexiconEntry | null {
  if (!isRecord(raw) || typeof raw.id !== 'number' || !isRecord(raw[field])) return null;
  const n = raw[field];
  const names = { fr: text(n.fr), en: text(n.en), es: text(n.es), pt: text(n.pt), de: text(n.de) };
  const img = typeof raw.img === 'string' && !raw.img.includes('undefined') ? raw.img : null;
  return { id: raw.id, names, img };
}

const rank = (name: string, q: string): number => {
  const n = normalizeName(name);
  if (n === q) return 0;
  if (n.startsWith(q)) return 1;
  return n.includes(` ${q}`) || n.includes(`'${q}`) ? 2 : 3;
};

/**
 * Entrées d'une réponse, rangées pour `query` : nom exact, puis début du nom, puis début d'un
 * mot, puis le reste (ordre du serveur). Les doublons (mêmes noms dans toutes les langues, fréquents
 * parmi les sorts de monstres) et les entrées sans nom en `lang` sont écartés.
 */
export function rankEntries(
  raw: unknown,
  category: Category,
  lang: Lang,
  query: string,
): LexiconEntry[] {
  const data = isRecord(raw) && Array.isArray(raw.data) ? raw.data : [];
  const q = normalizeName(query);
  const seen = new Set<string>();
  const entries: { entry: LexiconEntry; rank: number }[] = [];
  for (const item of data) {
    const entry = toEntry(item, category.field);
    if (!entry || entry.names[lang] === '') continue;
    const key = JSON.stringify(entry.names);
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({ entry, rank: rank(entry.names[lang], q) });
  }
  return entries
    .sort((a, b) => a.rank - b.rank)
    .slice(0, MAX_PER_CATEGORY)
    .map(({ entry }) => entry);
}

export type CategoryResult = { status: 'ok'; entries: LexiconEntry[] } | { status: 'error' };

export type LexiconSearch = {
  /**
   * Cherche `query` dans chaque catégorie, l'une après l'autre (file DofusDB), et passe chaque
   * résultat à `onResult` dès qu'il arrive. Une recherche plus récente (ou `cancel`) arrête la
   * précédente : elle ne lance plus de requête et ne rappelle plus `onResult`. Renvoie `false`
   * si elle a été arrêtée.
   */
  search(
    lang: Lang,
    query: string,
    onResult: (category: CategoryId, result: CategoryResult) => void,
  ): Promise<boolean>;
  cancel(): void;
};

/**
 * Réponse d'une catégorie. Le serveur ne renvoie qu'une page, sans ordre de pertinence : quand
 * elle est incomplète, le nom exact est demandé à part et placé en tête.
 */
async function fetchCategory(
  category: Category,
  lang: Lang,
  q: string,
  getJson?: HttpGetJson,
): Promise<{ data: unknown[] }> {
  const dataOf = (raw: unknown) => (isRecord(raw) && Array.isArray(raw.data) ? raw.data : []);
  const raw = await dofusdbGet(category.path, categoryQuery(category, lang, q), getJson);
  const data = dataOf(raw);
  const total = isRecord(raw) && typeof raw.total === 'number' ? raw.total : data.length;
  if (total <= data.length) return { data };
  const exact = await dofusdbGet(category.path, categoryQuery(category, lang, q, true), getJson);
  return { data: [...dataOf(exact), ...data] };
}

export function createLexiconSearch(getJson?: HttpGetJson): LexiconSearch {
  let generation = 0;
  const cache = createLru<string, LexiconEntry[]>(CACHED_QUERIES * CATEGORIES.length);

  return {
    async search(lang, query, onResult) {
      const token = ++generation;
      const q = normalizeName(query);
      for (const category of CATEGORIES) {
        if (token !== generation) return false;
        const key = `${lang}|${category.id}|${q}`;
        let entries = cache.get(key);
        if (!entries) {
          try {
            entries = rankEntries(
              await fetchCategory(category, lang, q, getJson),
              category,
              lang,
              q,
            );
            cache.set(key, entries);
          } catch (error) {
            if (token !== generation) return false;
            console.error(error);
            onResult(category.id, { status: 'error' });
            continue;
          }
          if (token !== generation) return false;
        }
        onResult(category.id, { status: 'ok', entries });
      }
      return token === generation;
    },
    cancel() {
      generation++;
    },
  };
}
