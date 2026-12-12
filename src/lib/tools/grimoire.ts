import { fold } from '../library';
import { ELEMENTS, type Element } from './boss_calc';
import { effectReference, formatEffectText, type EffectParam } from './effect_text';

// Grimoire : classes jouables et, par classe, leurs sorts en paires « sort | variante » au plus
// haut rang, effets rendus en texte, depuis `grimoire.json` (voir scripts/data/grimoire.ts).

/** `img` : chemin dans `images.tar`. */
export type Breed = { id: number; name: string; img: string | null };

/** Ligne d'effet. `element` : élément des dommages (ou vols), `null` pour tout autre effet. */
export type EffectLine = { text: string; element: Element | null; duration: number };

/** Sort lancé par un effet (« Lance : … ») : ses effets et les sorts qu'il lance à son tour. */
export type SpellCast = { name: string; effects: EffectLine[]; casts: SpellCast[] };

/** Rang affiché du sort. Une limite de lancers à 0 signifie « sans limite ». */
export type SpellLevel = {
  grade: number;
  minPlayerLevel: number;
  apCost: number;
  minRange: number;
  range: number;
  rangeBoostable: boolean;
  lineOfSight: boolean;
  /** Lancer en ligne seulement. */
  castInLine: boolean;
  /** Lancer en diagonale seulement. */
  castInDiagonal: boolean;
  cooldown: number;
  perTurn: number;
  perTarget: number;
  effects: EffectLine[];
  casts: SpellCast[];
  /** Vides si le sort ne fait pas de coup critique ou si ses effets n'y changent pas. */
  critical: EffectLine[];
  criticalCasts: SpellCast[];
};

export type Spell = { id: number; name: string; img: string | null; level: SpellLevel | null };

/** Un sort et sa variante (un seul sort si la variante manque). */
export type SpellPair = { id: number; spells: Spell[] };

type Raw = Record<string, unknown>;

const isRecord = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const ids = (v: unknown): number[] => list(v).filter((n): n is number => Number.isInteger(n));
const frText = (v: unknown): string =>
  isRecord(v) && typeof v.fr === 'string' ? v.fr : typeof v === 'string' ? v : '';
/**
 * Nom en texte brut. Certains noms de sorts portent du balisage : `<color=…>Marée Basse :</color>`,
 * `+1 {{spell,23996,1::Évolution}}` (lien vers un sort, dont on garde le texte).
 */
export const stripNameMarkup = (name: string): string =>
  name
    .replace(/\{\{[^}]*::([^}]*)\}\}/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/[\s:]+$/, '')
    .trim();
const plainName = (v: unknown): string => stripNameMarkup(frText(v));
const img = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

const ELEMENT_IDS: readonly Element[] = ELEMENTS.map((e) => e.id);

// --- Jeu de données ------------------------------------------------------------------------

type DataEffect = { effectId: number; params: [number, number, number]; duration: number };

type DataLevel = Omit<SpellLevel, 'effects' | 'casts' | 'critical' | 'criticalCasts'> & {
  critRate: number;
  effects: DataEffect[];
  critical: DataEffect[];
};

type DataSpell = { id: number; name: string; img: string | null; levels: DataLevel[] };

type EffectDef = { template: string; element: Element | null };

type NameKind = 'spell' | 'state' | 'monster';

/** `grimoire.json` indexé pour le rendu. */
export type Grimoire = {
  breeds: (Breed & { variants: { id: number; spells: number[] }[] })[];
  spells: Map<number, DataSpell>;
  effects: Map<number, EffectDef>;
  names: Record<NameKind, Map<number, string>>;
};

/** Effets visibles dans l'infobulle du jeu. */
function toEffects(v: unknown): DataEffect[] {
  return list(v).flatMap((e) =>
    isRecord(e) && typeof e.effectId === 'number' && e.visibleInTooltip === true
      ? [
          {
            effectId: e.effectId,
            params: [num(e.diceNum), num(e.diceSide), num(e.value)] as [number, number, number],
            duration: num(e.duration),
          },
        ]
      : [],
  );
}

function toLevel(raw: unknown): DataLevel | null {
  if (!isRecord(raw) || typeof raw.grade !== 'number') return null;
  return {
    grade: raw.grade,
    minPlayerLevel: num(raw.minPlayerLevel),
    apCost: num(raw.apCost),
    minRange: num(raw.minRange),
    range: num(raw.range),
    rangeBoostable: raw.rangeCanBeBoosted === true,
    lineOfSight: raw.castTestLos === true,
    castInLine: raw.castInLine === true,
    castInDiagonal: raw.castInDiagonal === true,
    cooldown: num(raw.minCastInterval),
    perTurn: num(raw.maxCastPerTurn),
    perTarget: num(raw.maxCastPerTarget),
    critRate: num(raw.criticalHitProbability),
    effects: toEffects(raw.effects),
    critical: toEffects(raw.criticalEffects),
  };
}

function toSpell(raw: unknown): DataSpell | null {
  if (!isRecord(raw) || typeof raw.id !== 'number') return null;
  const levels = list(raw.levels)
    .map(toLevel)
    .filter((l): l is DataLevel => l !== null)
    .sort((a, b) => a.grade - b.grade);
  return { id: raw.id, name: plainName(raw.n), img: img(raw.img), levels };
}

/** Dommages et vols d'un élément (catégorie 2, élément 0 à 4, hors soins). */
function toEffectDef(raw: Raw): EffectDef {
  const template = frText(raw.d);
  const damage = raw.category === 2 && num(raw.elementId) >= 0 && !/soin/i.test(template);
  return { template, element: damage ? (ELEMENT_IDS[num(raw.elementId)] ?? null) : null };
}

const byId = <T>(v: unknown, map: (raw: Raw) => T): Map<number, T> =>
  new Map(
    list(v).flatMap((raw) =>
      isRecord(raw) && typeof raw.id === 'number' ? [[raw.id, map(raw)] as const] : [],
    ),
  );

export function parseGrimoire(file: unknown): Grimoire {
  const g = isRecord(file) ? file : {};
  const spells = new Map(
    list(g.spells).flatMap((raw) => {
      const spell = toSpell(raw);
      return spell ? [[spell.id, spell] as const] : [];
    }),
  );
  const breeds = list(g.breeds).flatMap((raw) => {
    if (!isRecord(raw) || typeof raw.id !== 'number') return [];
    const name = frText(raw.n);
    if (name === '') return [];
    const heads = isRecord(raw.heads) ? raw.heads : {};
    const variants = list(raw.variants).flatMap((v) =>
      isRecord(v) && typeof v.id === 'number'
        ? [{ id: v.id, spells: ids(v.spells).filter((id) => spells.has(id)) }]
        : [],
    );
    return [{ id: raw.id, name, img: img(heads.male), variants }];
  });
  return {
    breeds,
    spells,
    effects: byId(g.effects, toEffectDef),
    names: {
      spell: byId(g.spellNames, (r) => plainName(r.n)),
      state: byId(g.states, (r) => plainName(r.n)),
      monster: byId(g.monsters, (r) => plainName(r.n)),
    },
  };
}

// --- Rendu ---------------------------------------------------------------------------------

/** « Pas d'effet supplémentaire » : effet de remplissage, jamais affiché. */
const NO_EXTRA_EFFECT = 666;

/** Profondeur maximale des sorts lancés par d'autres sorts (A lance B, qui lance C). */
const MAX_CAST_DEPTH = 2;

/**
 * Effets qui posent un piège, un glyphe ou une rune : comme « lance un sort », `#1` est le sort
 * déclenché et `#2` son rang (même règle que scripts/data/grimoire.ts).
 */
const PLACES_SPELL = new Set([400, 401, 402, 1091, 1165, 2022]);

/** Rang `grade` du sort, à défaut son plus haut rang. */
const levelAt = (spell: DataSpell, grade?: number): DataLevel | undefined =>
  (grade === undefined ? undefined : spell.levels.find((l) => l.grade === grade)) ??
  spell.levels.at(-1);

type Block = { lines: EffectLine[]; casts: SpellCast[] };

function renderEffects(g: Grimoire, effects: DataEffect[], chain: readonly number[]): Block {
  const lines = new Map<string, EffectLine>();
  const casts = new Map<string, SpellCast>();
  for (const effect of effects) {
    const def = g.effects.get(effect.effectId);
    if (!def || effect.effectId === NO_EXTRA_EFFECT) continue;
    if (def.template.trim() === '#1' || PLACES_SPELL.has(effect.effectId)) {
      const [spellId, grade] = effect.params;
      if (chain.length > MAX_CAST_DEPTH || chain.includes(spellId)) continue;
      const target = g.spells.get(spellId);
      const level = target && levelAt(target, grade);
      if (!target || !level) continue;
      const sub = renderEffects(g, level.effects, [...chain, spellId]);
      // Gardé même sans effet : le nom seul est une ligne d'infobulle (« +1 Évolution »).
      const entry = { name: target.name, effects: sub.lines, casts: sub.casts };
      casts.set(JSON.stringify(entry), entry);
      continue;
    }
    const params: EffectParam[] = [...effect.params];
    const ref = effectReference(def.template);
    if (ref) {
      const id = effect.params[(ref.from ?? ref.param) - 1] ?? 0;
      const name =
        (ref.kind === 'spell' ? g.spells.get(id)?.name : undefined) ?? g.names[ref.kind].get(id);
      params[ref.param - 1] = name ?? '';
    }
    const text = formatEffectText(def.template, params);
    const line = { text, element: def.element, duration: effect.duration };
    // Une même ligne répétée (cibles alliées puis ennemies…) n'est affichée qu'une fois.
    if (text !== '') lines.set(JSON.stringify(line), line);
  }
  return { lines: [...lines.values()], casts: [...casts.values()] };
}

/** Sort au rang `grade` (à défaut au plus haut rang), `null` s'il n'est pas dans le grimoire. */
export function renderSpell(g: Grimoire, spellId: number, grade?: number): Spell | null {
  const spell = g.spells.get(spellId);
  if (!spell || spell.name === '') return null;
  const found = levelAt(spell, grade);
  if (!found) return { id: spell.id, name: spell.name, img: spell.img, level: null };
  const { critRate, effects, critical, ...rest } = found;
  const normal = renderEffects(g, effects, [spell.id]);
  const crit: Block =
    critRate > 0 ? renderEffects(g, critical, [spell.id]) : { lines: [], casts: [] };
  const same = JSON.stringify(crit) === JSON.stringify(normal);
  return {
    id: spell.id,
    name: spell.name,
    img: spell.img,
    level: {
      ...rest,
      effects: normal.lines,
      casts: normal.casts,
      critical: same ? [] : crit.lines,
      criticalCasts: same ? [] : crit.casts,
    },
  };
}

/** Sorts d'une classe en paires « sort | variante », dans l'ordre du jeu, au plus haut rang. */
export function classSpells(g: Grimoire, breedId: number): SpellPair[] {
  const breed = g.breeds.find((b) => b.id === breedId);
  return (breed?.variants ?? []).flatMap((variant) => {
    const spells = variant.spells.flatMap((id) => renderSpell(g, id) ?? []);
    return spells.length > 0 ? [{ id: variant.id, spells }] : [];
  });
}

// --- Filtres -------------------------------------------------------------------------------

/** Lignes des sorts lancés, à toute profondeur. */
const castLines = (casts: readonly SpellCast[]): EffectLine[] =>
  casts.flatMap((c) => [...c.effects, ...castLines(c.casts)]);

const castNames = (casts: readonly SpellCast[]): string[] =>
  casts.flatMap((c) => [c.name, ...castNames(c.casts)]);

/** Éléments des dommages du sort (effets normaux, sorts lancés compris). */
export const spellElements = (spell: Spell): Element[] => {
  const level = spell.level;
  const lines = level ? [...level.effects, ...castLines(level.casts)] : [];
  return [...new Set(lines.flatMap((l) => l.element ?? []))];
};

const hasElement = (spell: Spell, element: Element | null) =>
  element === null || spellElements(spell).includes(element);

/** Paires dont au moins un sort fait des dommages de `element` (toutes si `null`). */
export function filterPairs(pairs: readonly SpellPair[], element: Element | null): SpellPair[] {
  return pairs.filter((pair) => pair.spells.some((s) => hasElement(s, element)));
}

export type SpellHit = { breedId: number; spell: Spell };

/**
 * Sorts de toutes les classes chargées dont le nom ou un effet (normal ou critique, sorts lancés
 * compris) contient `query`, sans accents ni casse, et qui font des dommages de `element` (si
 * donné).
 */
export function searchSpells(
  classes: Iterable<readonly [number, readonly SpellPair[]]>,
  query: string,
  element: Element | null,
): SpellHit[] {
  const needle = fold(query.trim());
  const hits: SpellHit[] = [];
  for (const [breedId, pairs] of classes) {
    for (const spell of pairs.flatMap((p) => p.spells)) {
      if (!hasElement(spell, element)) continue;
      const level = spell.level;
      const casts = level ? [...level.casts, ...level.criticalCasts] : [];
      const lines = level ? [...level.effects, ...level.critical, ...castLines(casts)] : [];
      const texts = [spell.name, ...castNames(casts), ...lines.map((l) => l.text)];
      if (texts.some((text) => fold(text).includes(needle))) hits.push({ breedId, spell });
    }
  }
  return hits;
}
