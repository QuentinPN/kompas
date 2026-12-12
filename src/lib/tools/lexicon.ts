import { fold } from '../library';
import type { Lang } from '../storage/settings';
import { stripNameMarkup } from './grimoire';

// Lexique : traduction des noms Dofus (FR / EN / ES / PT, DE en plus) par recherche locale dans
// les fichiers `lexicon-<catégorie>.json` du jeu de données (`[{ id, n: { fr, en, es, pt, de },
// icon? }]`, voir scripts/data/lexicon.ts). Chaque catégorie est indexée (noms repliés) à sa
// première recherche, par tranches pour ne pas figer la saisie.

export type LexiconNames = Record<Lang, string> & { de: string };

/** `img` : URL distante ou chemin dans `images.tar`. */
export type LexiconEntry = { id: number; names: LexiconNames; img: string | null };

export type CategoryId =
  | 'items'
  | 'monsters'
  | 'spells'
  | 'companions'
  | 'areas'
  | 'subareas'
  | 'dungeons'
  | 'quests'
  | 'achievements'
  | 'breeds';

type Category = {
  id: CategoryId;
  /** Image d'une entrée d'après son `icon` (et son id), `null` si la catégorie n'en a pas. */
  image?: (icon: number, id: number) => string | null;
};

/** Icône d'un objet (serveur d'images de dofusdude). */
export const ITEM_ICON = (icon: number) =>
  `https://api.dofusdu.de/dofus3/v1/img/item/${icon}-64.png`;

/** Catégories, dans l'ordre d'affichage. */
export const CATEGORIES: readonly Category[] = [
  { id: 'items', image: ITEM_ICON },
  { id: 'monsters', image: (icon) => `monsters/${icon}.png` },
  { id: 'spells', image: (icon) => `spells/${icon}.png` },
  { id: 'companions', image: (icon) => `companions/${icon}.png` },
  { id: 'areas' },
  { id: 'subareas' },
  { id: 'dungeons' },
  { id: 'quests' },
  { id: 'achievements' },
  { id: 'breeds', image: (_icon, id) => `heads/${id}0.png` },
];

export const MIN_QUERY_LENGTH = 2;
/** Résultats gardés par catégorie. */
export const MAX_PER_CATEGORY = 10;
/** Entrées indexées entre deux pauses rendues au navigateur. */
const INDEX_CHUNK = 2000;

const LANGS = ['fr', 'en', 'es', 'pt', 'de'] as const;

/** Forme comparable d'un nom ou d'une saisie : minuscules, sans accents ni ligatures. */
export const normalizeName = (text: string): string =>
  fold(text).replaceAll('œ', 'oe').replaceAll('æ', 'ae').replace(/\s+/g, ' ').trim();

type Indexed = { entry: LexiconEntry; folded: Record<Lang, string> };
export type CategoryIndex = readonly Indexed[];

type Raw = Record<string, unknown>;
const isRecord = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === 'string' ? stripNameMarkup(v) : '');

function toIndexed(raw: unknown, category: Category): Indexed | null {
  if (!isRecord(raw) || typeof raw.id !== 'number' || !isRecord(raw.n)) return null;
  const n = raw.n;
  const names = Object.fromEntries(LANGS.map((l) => [l, text(n[l])])) as LexiconNames;
  const icon = typeof raw.icon === 'number' && raw.icon > 0 ? raw.icon : null;
  const img =
    category.image && (icon !== null || category.id === 'breeds')
      ? category.image(icon ?? 0, raw.id)
      : null;
  const folded = {
    fr: normalizeName(names.fr),
    en: normalizeName(names.en),
    es: normalizeName(names.es),
    pt: normalizeName(names.pt),
  };
  return { entry: { id: raw.id, names, img }, folded };
}

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Index d'un fichier `lexicon-*.json`, construit par tranches de `INDEX_CHUNK` entrées. */
export async function buildIndex(file: unknown, category: Category): Promise<CategoryIndex> {
  const rows = Array.isArray(file) ? file : [];
  const index: Indexed[] = [];
  for (let i = 0; i < rows.length; i += INDEX_CHUNK) {
    if (i > 0) await pause();
    for (const raw of rows.slice(i, i + INDEX_CHUNK)) {
      const item = toIndexed(raw, category);
      if (item) index.push(item);
    }
  }
  return index;
}

/**
 * Rang d'un nom replié pour la saisie `q` (repliée) : 0 nom exact, 1 début du nom, 2 début d'un
 * mot, 3 ailleurs dans le nom ; `null` s'il ne la contient pas.
 */
function rank(name: string, q: string): number | null {
  const at = name.indexOf(q);
  if (at === -1) return null;
  if (name === q) return 0;
  if (at === 0) return 1;
  for (let i = at; i !== -1; i = name.indexOf(q, i + 1)) {
    if (!/[\p{L}\p{N}]/u.test(name[i - 1] ?? '')) return 2;
  }
  return 3;
}

/**
 * Entrées dont le nom en `lang` contient `query` (sans accents, casse ni ligatures), rangées :
 * nom exact, début du nom, début d'un mot, ailleurs ; à rang égal, le nom le plus court. Les
 * doublons (mêmes noms dans toutes les langues, fréquents parmi les sorts de monstres) sont
 * écartés. `MAX_PER_CATEGORY` au plus.
 */
export function searchIndex(index: CategoryIndex, lang: Lang, query: string): LexiconEntry[] {
  const q = normalizeName(query);
  if (q === '') return [];
  const hits: { item: Indexed; rank: number }[] = [];
  for (const item of index) {
    const r = rank(item.folded[lang], q);
    if (r !== null) hits.push({ item, rank: r });
  }
  hits.sort(
    (a, b) =>
      a.rank - b.rank ||
      a.item.folded[lang].length - b.item.folded[lang].length ||
      a.item.folded[lang].localeCompare(b.item.folded[lang]) ||
      a.item.entry.id - b.item.entry.id,
  );
  const seen = new Set<string>();
  const entries: LexiconEntry[] = [];
  for (const { item } of hits) {
    const key = JSON.stringify(item.entry.names);
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push(item.entry);
    if (entries.length === MAX_PER_CATEGORY) break;
  }
  return entries;
}

export type CategoryResult = { status: 'ok'; entries: LexiconEntry[] } | { status: 'error' };

export type LexiconSearch = {
  /**
   * Cherche `query` dans chaque catégorie, l'une après l'autre, et passe chaque résultat à
   * `onResult`. Une recherche plus récente (ou `cancel`) arrête la précédente : elle ne rappelle
   * plus `onResult`. Renvoie `false` si elle a été arrêtée.
   */
  search(
    lang: Lang,
    query: string,
    onResult: (category: CategoryId, result: CategoryResult) => void,
  ): Promise<boolean>;
  cancel(): void;
};

/** `load` : contenu JSON de `lexicon-<id>.json`. Les index sont gardés en mémoire. */
export function createLexiconSearch(load: (id: CategoryId) => Promise<unknown>): LexiconSearch {
  let generation = 0;
  const indexes = new Map<CategoryId, Promise<CategoryIndex>>();
  const indexOf = (category: Category) => {
    let index = indexes.get(category.id);
    if (!index) {
      index = load(category.id).then((file) => buildIndex(file, category));
      indexes.set(category.id, index);
      index.catch(() => indexes.delete(category.id));
    }
    return index;
  };

  return {
    async search(lang, query, onResult) {
      const token = ++generation;
      for (const category of CATEGORIES) {
        let result: CategoryResult;
        try {
          result = { status: 'ok', entries: searchIndex(await indexOf(category), lang, query) };
        } catch (error) {
          console.error(error);
          result = { status: 'error' };
        }
        if (token !== generation) return false;
        onResult(category.id, result);
        // Laisse passer la saisie entre deux catégories.
        await pause();
        if (token !== generation) return false;
      }
      return true;
    },
    cancel() {
      generation++;
    },
  };
}
