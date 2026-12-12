import type { Guide, GuideProgress, Pos } from '../types';

// Outil Tour du Monde : listes de `checklists.json` (voir scripts/data/checklists.ts) et coche
// déduite des guides Ganymède téléchargés. Une étape de guide cite un donjon ou un monstre par
// `<span class="tag-dungeon|tag-monster" data-id="…">` (id du jeu) : une ligne est faite quand une
// étape qui la cite est passée dans un guide suivi par le profil, ou quand la case de cette étape
// qui contient la citation est cochée.

export const LIST_IDS = ['metag', 'emma', 'ocre', 'emeraude'] as const;
export type ListId = (typeof LIST_IDS)[number];

/**
 * Listes cochées par la progression des guides : y passer un donjon suffit. Pour l'Ocre et
 * l'Émeraude, il faut capturer ou rapporter une âme, ce qu'un guide ne dit pas : le guide n'y sert
 * qu'à indiquer où aller.
 */
export const AUTO_TICKED: ReadonlySet<ListId> = new Set(['metag', 'emma']);

export type TourItem = {
  key: string;
  /** Nom de la ligne : donjon (Tour du Monde), boss (Émeraude) ou monstre à capturer (Ocre). */
  name: string;
  /** Donjon, quand la ligne en a un et qu'il ne sert pas déjà de nom (Ocre, Émeraude). */
  dungeon: string | null;
  dungeonId: number | null;
  monsterIds: number[];
  minLevel: number | null;
  /** Nom de la pierre d'âme. */
  stone: string | null;
  /** Sortie du donjon sur la carte du monde ; `null` dans une instance. */
  pos: Pos | null;
};

export type TourList = {
  id: ListId;
  items: TourItem[];
  /** Groupes (Ocre), dans l'ordre ; `null` pour une liste à plat. */
  groups: { id: string; name: string; keys: string[] }[] | null;
  /** Donjons où rien n'est à capturer (Ocre). */
  noCapture: string[];
};

type Raw = Record<string, unknown>;

const isRecord = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const frText = (v: unknown): string => (isRecord(v) && typeof v.fr === 'string' ? v.fr.trim() : '');
const intOrNull = (v: unknown): number | null => (Number.isInteger(v) ? (v as number) : null);
const ints = (v: unknown): number[] =>
  Array.isArray(v) ? v.filter((n): n is number => Number.isInteger(n)) : [];
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : [];

function toItem(raw: unknown): TourItem | null {
  if (!isRecord(raw) || typeof raw.key !== 'string') return null;
  const dungeon = frText(raw.n);
  const label = typeof raw.label === 'string' ? raw.label.trim() : frText(raw.boss);
  const name = label || dungeon;
  if (name === '') return null;
  const pos = isRecord(raw.pos) ? raw.pos : null;
  const x = intOrNull(pos?.x);
  const y = intOrNull(pos?.y);
  return {
    key: raw.key,
    name,
    dungeon: label && dungeon ? dungeon : null,
    dungeonId: intOrNull(raw.dungeonId),
    monsterIds: ints(raw.monsterIds),
    minLevel: intOrNull(raw.minLevel),
    stone: frText(isRecord(raw.stone) ? raw.stone.n : null) || null,
    pos: x !== null && y !== null ? { x, y } : null,
  };
}

/** Listes de `checklists.json` (`{ lists: [...] }`) ; une liste inconnue ou vide est écartée. */
export function toTourLists(file: unknown): TourList[] {
  const lists = isRecord(file) && Array.isArray(file.lists) ? file.lists : [];
  return lists
    .flatMap((raw): TourList[] => {
      if (!isRecord(raw) || !LIST_IDS.includes(raw.id as ListId)) return [];
      const items = (Array.isArray(raw.items) ? raw.items : []).flatMap((i) => toItem(i) ?? []);
      if (items.length === 0) return [];
      const groups = Array.isArray(raw.groups)
        ? raw.groups.flatMap((g) =>
            isRecord(g) && typeof g.id === 'string' && typeof g.name === 'string'
              ? [{ id: g.id, name: g.name, keys: strings(g.keys) }]
              : [],
          )
        : null;
      const noCapture = (Array.isArray(raw.noCapture) ? raw.noCapture : []).flatMap((c) => {
        if (!isRecord(c)) return [];
        const name = frText(c.n) || (typeof c.label === 'string' ? c.label.trim() : '');
        return name ? [name] : [];
      });
      return [{ id: raw.id as ListId, items, groups, noCapture }];
    })
    .sort((a, b) => LIST_IDS.indexOf(a.id) - LIST_IDS.indexOf(b.id));
}

// --- Citations dans les guides -------------------------------------------------------------------

/** Une étape (index 0-based) qui cite un donjon ou un monstre, et la case qui contient la citation. */
export type Mention = { step: number; stepId: number; checkbox: number | null };

/** Citations d'un guide, par `d:<id donjon>` et `m:<id monstre>`, dans l'ordre des étapes. */
export type GuideIndex = Map<string, Mention[]>;

const TAGS: Record<string, 'd' | 'm'> = { 'tag-dungeon': 'd', 'tag-monster': 'm' };
const TAG_SELECTOR = '.tag-dungeon[data-id], .tag-monster[data-id]';
const CHECKBOX = 'input[type="checkbox" i]';
const ID = /^\d{1,12}$/;

const indexes = new WeakMap<Guide, GuideIndex>();

/**
 * Citations d'un guide, calculées une fois par version (un guide mis à jour est un nouvel objet).
 * Le HTML lu est celui du serveur, non assaini : seul `data-id` porte l'id du jeu, et rien n'est
 * inséré dans la page. Les cases sont comptées dans l'ordre du document, comme à l'affichage (le
 * nettoyage ne retire que les champs qui ne sont pas des cases).
 */
export function indexGuide(guide: Guide): GuideIndex {
  const known = indexes.get(guide);
  if (known) return known;
  const index: GuideIndex = new Map();
  const parser = new DOMParser();
  guide.steps.forEach((step, stepIndex) => {
    if (!step.html.includes('tag-dungeon') && !step.html.includes('tag-monster')) return;
    const doc = parser.parseFromString(step.html, 'text/html');
    const boxes = [...doc.querySelectorAll(CHECKBOX)];
    const seen = new Set<string>();
    for (const tag of doc.querySelectorAll(TAG_SELECTOR)) {
      const kind = [...tag.classList].map((c) => TAGS[c]).find(Boolean);
      const id = tag.getAttribute('data-id') ?? '';
      if (!kind || !ID.test(id)) continue;
      const box = tag.closest('li[data-type="taskItem"]')?.querySelector(CHECKBOX);
      const checkbox = box ? boxes.indexOf(box) : -1;
      const mention = {
        step: stepIndex,
        stepId: step.id,
        checkbox: checkbox >= 0 ? checkbox : null,
      };
      const key = `${kind}:${Number(id)}`;
      // Une même citation répétée dans la même case ne compte qu'une fois.
      const dedupe = `${key}/${mention.checkbox}`;
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      index.set(key, [...(index.get(key) ?? []), mention]);
    }
  });
  indexes.set(guide, index);
  return index;
}

/** Un guide téléchargé, son index et la progression du profil actif (absente : guide non suivi). */
export type IndexedGuide = {
  id: number;
  name: string;
  index: GuideIndex;
  progress: GuideProgress | undefined;
};

export type GuideHit = { guideId: number; guideName: string } & Mention;

export type ItemStatus = {
  done: boolean;
  /** Valeur fixée à la main, `null` si la ligne suit les guides. */
  manual: boolean | null;
  /** Étape passée (ou case cochée) qui fait la ligne. */
  auto: GuideHit | null;
  /** Prochaine étape qui cite la ligne, quand elle n'est pas faite par un guide. */
  next: GuideHit | null;
};

function mentionsOf(item: TourItem, index: GuideIndex): Mention[] {
  const keys = [
    ...(item.dungeonId !== null ? [`d:${item.dungeonId}`] : []),
    ...item.monsterIds.map((id) => `m:${id}`),
  ];
  return keys.flatMap((k) => index.get(k) ?? []).sort((a, b) => a.step - b.step);
}

const isPassed = (m: Mention, p: GuideProgress): boolean =>
  m.step < p.currentStep || (m.checkbox !== null && !!p.checked[m.step]?.includes(m.checkbox));

/**
 * État d'une ligne. Faite par un guide : une citation dans un guide suivi est avant l'étape
 * courante, ou dans une case cochée (le premier guide de `guides` qui la fait l'emporte, à sa
 * première citation). Sinon, prochaine étape : la plus proche de l'étape courante dans un guide
 * suivi, à défaut la première citation d'un guide téléchargé non suivi. La valeur fixée à la main
 * prime. Sans `autoTick` (listes de captures), les guides ne cochent rien : seule la prochaine
 * étape non passée est indiquée.
 */
export function itemStatus(
  item: TourItem,
  guides: readonly IndexedGuide[],
  manual: boolean | undefined,
  autoTick: boolean,
): ItemStatus {
  let auto: GuideHit | null = null;
  let next: { hit: GuideHit; distance: number } | null = null;
  let other: GuideHit | null = null;
  for (const guide of guides) {
    const mentions = mentionsOf(item, guide.index);
    const hit = (m: Mention): GuideHit => ({ guideId: guide.id, guideName: guide.name, ...m });
    const { progress } = guide;
    if (!progress) {
      const first = mentions[0];
      if (!other && first) other = hit(first);
      continue;
    }
    const passed = mentions.find((m) => isPassed(m, progress));
    if (passed && autoTick) {
      auto = hit(passed);
      break;
    }
    for (const m of mentions) {
      if (isPassed(m, progress)) continue;
      const distance = m.step - progress.currentStep;
      if (!next || distance < next.distance) next = { hit: hit(m), distance };
    }
  }
  return {
    done: manual ?? auto !== null,
    manual: manual ?? null,
    auto,
    next: auto ? null : (next?.hit ?? other),
  };
}

/**
 * Valeur à enregistrer quand on clique la case d'une ligne : l'inverse de ce qu'elle affiche, ou
 * `null` (suivre les guides) quand les guides donnent déjà ce résultat.
 */
export function toggledOverride(status: ItemStatus): boolean | null {
  const wanted = !status.done;
  return wanted === (status.auto !== null) ? null : wanted;
}
