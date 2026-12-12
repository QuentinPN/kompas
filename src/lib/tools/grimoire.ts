import { cachedQuery, dofusdbGetAll, dofusdbGetByIds, type CacheOptions } from '../dofusdb';
import { fold } from '../library';
import type { HttpGetJson } from '../platform/http';
import { ELEMENTS, type Element } from './boss_calc';
import { effectReference, formatEffectText, type EffectParam } from './effect_text';

// Grimoire : classes jouables (DofusDB `/breeds`) et, par classe, ses sorts en paires « sort |
// variante » (`/spell-variants`) au plus haut rang (`/spell-levels`), effets déjà rendus en texte
// (`/effects`, noms de sorts `/spells`, d'états `/spell-states` et d'invocations `/monsters`).
// Le cache ne garde que ces champs.

export type Breed = { id: number; name: string; img: string | null };

/** Ligne d'effet. `element` : élément des dommages (ou vols), `null` pour tout autre effet. */
export type EffectLine = { text: string; element: Element | null; duration: number };

/** Sort lancé par un effet (« Lance : … ») : ses effets et les sorts qu'il lance à son tour. */
export type SpellCast = { name: string; effects: EffectLine[]; casts: SpellCast[] };

/** Plus haut rang du sort. Une limite de lancers à 0 signifie « sans limite ». */
export type SpellLevel = {
  grade: number;
  minPlayerLevel: number;
  apCost: number;
  minRange: number;
  range: number;
  rangeBoostable: boolean;
  lineOfSight: boolean;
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
const ids = (v: unknown): number[] =>
  Array.isArray(v) ? v.filter((n): n is number => Number.isInteger(n)) : [];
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

// --- Classes -------------------------------------------------------------------------------

function toBreed(raw: unknown): Breed | null {
  if (!isRecord(raw) || typeof raw.id !== 'number') return null;
  const name = frText(raw.shortName);
  return name === '' ? null : { id: raw.id, name, img: img(raw.img) };
}

const isBreed = (v: unknown): v is Breed =>
  isRecord(v) &&
  typeof v.id === 'number' &&
  typeof v.name === 'string' &&
  (v.img === null || typeof v.img === 'string');

const isBreedList = (v: unknown): v is Breed[] =>
  Array.isArray(v) && v.length > 0 && v.every(isBreed);

/** Classes jouables, dans l'ordre du jeu (id). */
export function loadBreeds(
  options: CacheOptions<Breed[]> & { getJson?: HttpGetJson } = {},
): Promise<Breed[]> {
  const { getJson, ...cache } = options;
  return cachedQuery(
    {
      key: 'grimoire:breeds:v1',
      isValid: isBreedList,
      load: () =>
        dofusdbGetAll('breeds', { $select: ['id', 'shortName', 'img'] }, toBreed, getJson),
    },
    cache,
  );
}

// --- Sorts d'une classe --------------------------------------------------------------------

type RawSpell = { id: number; name: string; img: string | null; order: number; levelId: number };
type RawVariant = { id: number; spells: RawSpell[] };

function toRawSpell(raw: unknown): RawSpell | null {
  if (!isRecord(raw) || typeof raw.id !== 'number') return null;
  const name = plainName(raw.name);
  const levelId = ids(raw.spellLevels).at(-1);
  if (name === '' || levelId === undefined) return null;
  return { id: raw.id, name, img: img(raw.img), order: num(raw.order), levelId };
}

function toVariant(raw: unknown): RawVariant | null {
  if (!isRecord(raw) || typeof raw.id !== 'number' || !Array.isArray(raw.spells)) return null;
  const byId = new Map(
    raw.spells.map(toRawSpell).flatMap((s) => (s === null ? [] : [[s.id, s] as const])),
  );
  // `spellIds` donne l'ordre : le sort, puis sa variante.
  const spells = ids(raw.spellIds).flatMap((id) => byId.get(id) ?? []);
  return spells.length === 0 ? null : { id: raw.id, spells };
}

type RawEffect = { effectId: number; params: [number, number, number]; duration: number };
type RawLevel = Omit<SpellLevel, 'effects' | 'critical'> & {
  id: number;
  critRate: number;
  effects: RawEffect[];
  critical: RawEffect[];
};

function toEffects(v: unknown): RawEffect[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((e) =>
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

const LEVEL_FIELDS = {
  grade: 'grade',
  minPlayerLevel: 'minPlayerLevel',
  apCost: 'apCost',
  minRange: 'minRange',
  range: 'range',
  cooldown: 'minCastInterval',
  perTurn: 'maxCastPerTurn',
  perTarget: 'maxCastPerTarget',
  critRate: 'criticalHitProbability',
} as const;

const LEVEL_SELECT = [
  'id',
  ...Object.values(LEVEL_FIELDS),
  'rangeCanBeBoosted',
  'castTestLos',
  'hideEffects',
  'effects',
  'criticalEffect',
];

function toLevel(raw: unknown): RawLevel | null {
  if (!isRecord(raw) || typeof raw.id !== 'number') return null;
  const level = { id: raw.id } as RawLevel;
  for (const [field, source] of Object.entries(LEVEL_FIELDS)) {
    level[field as keyof typeof LEVEL_FIELDS] = num(raw[source]);
  }
  const hidden = raw.hideEffects === true;
  return {
    ...level,
    rangeBoostable: raw.rangeCanBeBoosted === true,
    lineOfSight: raw.castTestLos === true,
    effects: hidden ? [] : toEffects(raw.effects),
    critical: hidden ? [] : toEffects(raw.criticalEffect),
  };
}

type EffectDef = { id: number; template: string; element: Element | null };

/** Dommages et vols d'un élément (catégorie 2, élément 0 à 4, hors soins). */
function toEffectDef(raw: unknown): EffectDef | null {
  if (!isRecord(raw) || typeof raw.id !== 'number') return null;
  const template = frText(raw.description);
  const element = ELEMENT_IDS[num(raw.elementId)] ?? null;
  const damage = raw.category === 2 && num(raw.elementId) >= 0 && !/soin/i.test(template);
  return { id: raw.id, template, element: damage ? element : null };
}

type Named = { id: number; name: string };

function toNamed(raw: unknown): Named | null {
  if (!isRecord(raw) || typeof raw.id !== 'number') return null;
  const name = plainName(raw.name);
  return name === '' ? null : { id: raw.id, name };
}

/** « Pas d'effet supplémentaire » : effet de remplissage, jamais affiché. */
const NO_EXTRA_EFFECT = 666;

/** Profondeur maximale des sorts lancés par d'autres sorts (A lance B, qui lance C). */
const MAX_CAST_DEPTH = 2;

type CastTarget = { id: number; name: string; levelIds: number[] };

function toCastTarget(raw: unknown): CastTarget | null {
  if (!isRecord(raw) || typeof raw.id !== 'number') return null;
  const name = plainName(raw.name);
  const levelIds = ids(raw.spellLevels);
  return name === '' || levelIds.length === 0 ? null : { id: raw.id, name, levelIds };
}

type Block = { lines: EffectLine[]; casts: SpellCast[] };

async function fetchClassSpells(breedId: number, getJson?: HttpGetJson): Promise<SpellPair[]> {
  const variants = await dofusdbGetAll('spell-variants', { breedId }, toVariant, getJson);
  const spells = variants.flatMap((v) => v.spells);

  const levels = new Map<number, RawLevel>();
  const defs = new Map<number, EffectDef>();
  /** Rangs pas encore chargés, avec les définitions de leurs effets ; renvoie les nouveaux. */
  const addLevels = async (levelIds: number[]): Promise<RawLevel[]> => {
    const fresh = await dofusdbGetByIds(
      'spell-levels',
      levelIds.filter((id) => !levels.has(id)),
      { $select: LEVEL_SELECT },
      toLevel,
      getJson,
    );
    for (const level of fresh) levels.set(level.id, level);
    const effectIds = fresh
      .flatMap((l) => [...l.effects, ...l.critical])
      .map((e) => e.effectId)
      .filter((id) => !defs.has(id));
    for (const def of await dofusdbGetByIds(
      'effects',
      effectIds,
      { $select: ['id', 'description', 'elementId', 'category'] },
      toEffectDef,
      getJson,
    )) {
      defs.set(def.id, def);
    }
    return fresh;
  };

  // Modèle « #1 » seul : l'effet lance le sort `#1` au rang `#2`.
  const castOf = (effect: RawEffect) =>
    defs.get(effect.effectId)?.template.trim() === '#1'
      ? { spellId: effect.params[0], grade: effect.params[1] }
      : null;
  const targets = new Map<number, CastTarget>();
  const castLevelId = (cast: { spellId: number; grade: number }) => {
    const target = targets.get(cast.spellId);
    return target && (target.levelIds[cast.grade - 1] ?? target.levelIds.at(-1));
  };

  let frontier = await addLevels(spells.map((s) => s.levelId));
  for (let depth = 0; depth < MAX_CAST_DEPTH && frontier.length > 0; depth++) {
    const casts = frontier
      .flatMap((l) => [...l.effects, ...l.critical])
      .flatMap((e) => castOf(e) ?? []);
    const unknown = casts.map((c) => c.spellId).filter((id) => !targets.has(id));
    for (const target of await dofusdbGetByIds(
      'spells',
      unknown,
      { $select: ['id', 'name', 'spellLevels'] },
      toCastTarget,
      getJson,
    )) {
      targets.set(target.id, target);
    }
    frontier = await addLevels(casts.flatMap((c) => castLevelId(c) ?? []));
  }

  // Noms des sorts (hors classe), états et invocations cités par les effets.
  const used = [...levels.values()].flatMap((l) => [...l.effects, ...l.critical]);
  const classSpells = new Map(spells.map((s) => [s.id, s.name]));
  const referenced = (effect: RawEffect) => {
    const ref = effectReference(defs.get(effect.effectId)?.template ?? '');
    return ref && { ...ref, id: effect.params[(ref.from ?? ref.param) - 1] ?? 0 };
  };
  const wanted = { spell: new Set<number>(), state: new Set<number>(), monster: new Set<number>() };
  for (const effect of used) {
    const ref = referenced(effect);
    if (ref && !(ref.kind === 'spell' && classSpells.has(ref.id))) wanted[ref.kind].add(ref.id);
  }
  const names = async (path: string, list: Set<number>) =>
    new Map(
      (await dofusdbGetByIds(path, list, { $select: ['id', 'name'] }, toNamed, getJson)).map(
        (n) => [n.id, n.name],
      ),
    );
  const lookup = {
    spell: new Map([...classSpells, ...(await names('spells', wanted.spell))]),
    state: await names('spell-states', wanted.state),
    monster: await names('monsters', wanted.monster),
  };

  /**
   * Lignes d'effets et sorts lancés. `chain` : sorts en cours de rendu, du sort affiché au plus
   * imbriqué ; un sort déjà dans la chaîne (boucle) ou au-delà de `MAX_CAST_DEPTH` est ignoré.
   */
  const render = (effects: RawEffect[], chain: readonly number[]): Block => {
    const lines = new Map<string, EffectLine>();
    const casts = new Map<string, SpellCast>();
    for (const effect of effects) {
      const def = defs.get(effect.effectId);
      if (!def || effect.effectId === NO_EXTRA_EFFECT) continue;
      const cast = castOf(effect);
      if (cast) {
        if (chain.length > MAX_CAST_DEPTH || chain.includes(cast.spellId)) continue;
        const target = targets.get(cast.spellId);
        const level = levels.get(castLevelId(cast) ?? -1);
        if (!target || !level) continue;
        const sub = render(level.effects, [...chain, cast.spellId]);
        // Gardé même sans effet : le nom seul est une ligne d'infobulle (« +1 Évolution »).
        const entry = { name: target.name, effects: sub.lines, casts: sub.casts };
        casts.set(JSON.stringify(entry), entry);
        continue;
      }
      const params: EffectParam[] = [...effect.params];
      const ref = referenced(effect);
      if (ref) params[ref.param - 1] = lookup[ref.kind].get(ref.id) ?? '';
      const text = formatEffectText(def.template, params);
      const line = { text, element: def.element, duration: effect.duration };
      // Une même ligne répétée (cibles alliées puis ennemies…) n'est affichée qu'une fois.
      if (text !== '') lines.set(JSON.stringify(line), line);
    }
    return { lines: [...lines.values()], casts: [...casts.values()] };
  };

  const toSpell = (raw: RawSpell): Spell => {
    const found = levels.get(raw.levelId);
    if (!found) return { id: raw.id, name: raw.name, img: raw.img, level: null };
    const { id: _id, critRate, effects: normalEffects, critical: critEffects, ...rest } = found;
    const normal = render(normalEffects, [raw.id]);
    const crit: Block = critRate > 0 ? render(critEffects, [raw.id]) : { lines: [], casts: [] };
    const same = JSON.stringify(crit) === JSON.stringify(normal);
    return {
      id: raw.id,
      name: raw.name,
      img: raw.img,
      level: {
        ...rest,
        effects: normal.lines,
        casts: normal.casts,
        critical: same ? [] : crit.lines,
        criticalCasts: same ? [] : crit.casts,
      },
    };
  };

  return variants
    .sort((a, b) => (a.spells[0]?.order ?? 0) - (b.spells[0]?.order ?? 0))
    .map((v) => ({ id: v.id, spells: v.spells.map(toSpell) }));
}

const isLine = (v: unknown): v is EffectLine =>
  isRecord(v) &&
  typeof v.text === 'string' &&
  typeof v.duration === 'number' &&
  (v.element === null || ELEMENT_IDS.includes(v.element as Element));

const isLines = (v: unknown): v is EffectLine[] => Array.isArray(v) && v.every(isLine);

const isCasts = (v: unknown): v is SpellCast[] =>
  Array.isArray(v) &&
  v.every(
    (c) => isRecord(c) && typeof c.name === 'string' && isLines(c.effects) && isCasts(c.casts),
  );

const isLevel = (v: unknown): v is SpellLevel =>
  isRecord(v) &&
  Object.keys(LEVEL_FIELDS).every((f) => f === 'critRate' || typeof v[f] === 'number') &&
  typeof v.rangeBoostable === 'boolean' &&
  typeof v.lineOfSight === 'boolean' &&
  isLines(v.effects) &&
  isCasts(v.casts) &&
  isLines(v.critical) &&
  isCasts(v.criticalCasts);

const isSpell = (v: unknown): v is Spell =>
  isRecord(v) &&
  typeof v.id === 'number' &&
  typeof v.name === 'string' &&
  (v.img === null || typeof v.img === 'string') &&
  (v.level === null || isLevel(v.level));

const isPairList = (v: unknown): v is SpellPair[] =>
  Array.isArray(v) &&
  v.length > 0 &&
  v.every(
    (p) =>
      isRecord(p) && typeof p.id === 'number' && Array.isArray(p.spells) && p.spells.every(isSpell),
  );

/**
 * Sorts d'une classe en paires « sort | variante », dans l'ordre du jeu, depuis le cache
 * `dofusdb.json` (7 jours, relu en arrière-plan ensuite). Version de clé à changer quand le
 * rendu des effets change : le texte est stocké déjà formaté.
 */
export function loadClassSpells(
  breedId: number,
  options: CacheOptions<SpellPair[]> & { getJson?: HttpGetJson } = {},
): Promise<SpellPair[]> {
  const { getJson, ...cache } = options;
  return cachedQuery(
    {
      key: `grimoire:class:v5:${breedId}`,
      isValid: isPairList,
      load: () => fetchClassSpells(breedId, getJson),
    },
    cache,
  );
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
