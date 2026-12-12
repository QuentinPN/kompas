import { effectVisibleInTooltip, spellLevelFlags } from './flags.ts';
import { text } from './i18n.ts';
import { byId, groupBy, list, num, nums, str, sub, type Raw } from './unity.ts';

/** Profondeur des sorts lancés par d'autres sorts (A lance B, qui lance C). */
export const MAX_CAST_DEPTH = 2;

/**
 * Effets qui posent un piège, un glyphe ou une rune : `diceNum` est le sort déclenché, `diceSide`
 * son rang (vérifié sur toutes leurs occurrences).
 */
const PLACES_SPELL = new Set([400, 401, 402, 1091, 1165, 2022]);

export type SpellRef = { spellId: number; grade: number };

/**
 * Sort lancé par un effet : modèle de description réduit à `#1` (« lance le sort ») ou pose de
 * piège, glyphe ou rune. `null` sinon.
 */
export function castOf(effect: Raw, template: string | undefined): SpellRef | null {
  const actionId = num(effect.actionId);
  if (template?.trim() !== '#1' && !PLACES_SPELL.has(actionId)) return null;
  return { spellId: num(effect.diceNum), grade: num(effect.diceSide) };
}

type Kind = 'spell' | 'state' | 'monster';

/**
 * Donnée nommée par un paramètre du modèle français : « #1 : … » (sort, `diceNum`), « sort #2 »
 * sans `#1` (sort, `value`), « état #3 » (état, `value`), « Invoque : #1 » (monstre, `diceNum`).
 */
export function referenceOf(
  effect: Raw,
  template: string | undefined,
): { kind: Kind; id: number } | null {
  const t = template ?? '';
  if (/^\s*#1\s*:/.test(t)) return { kind: 'spell', id: num(effect.diceNum) };
  if (/\bsort\s+#2/i.test(t) && !t.includes('#1')) return { kind: 'spell', id: num(effect.value) };
  if (/(?:^|\P{L})état\s+#3/iu.test(t)) return { kind: 'state', id: num(effect.value) };
  if (/(?:^\s*invoque|invocation)\s*:\s*#1/i.test(t))
    return { kind: 'monster', id: num(effect.diceNum) };
  return null;
}

/**
 * Sorts atteints depuis `roots` par les effets « lance un sort » (normaux et critiques), jusqu'à
 * `maxDepth` niveaux. Renvoie chaque sort avec sa profondeur minimale.
 */
export function castClosure(
  roots: Iterable<number>,
  castsOf: (spellId: number) => readonly SpellRef[],
  maxDepth = MAX_CAST_DEPTH,
): Map<number, number> {
  const depth = new Map<number, number>();
  let frontier = [...new Set(roots)];
  for (const id of frontier) depth.set(id, 0);
  for (let d = 1; d <= maxDepth && frontier.length > 0; d++) {
    const next: number[] = [];
    for (const id of frontier) {
      for (const cast of castsOf(id)) {
        if (!depth.has(cast.spellId)) {
          depth.set(cast.spellId, d);
          next.push(cast.spellId);
        }
      }
    }
    frontier = next;
  }
  return depth;
}

function zone(raw: unknown) {
  const z = sub(raw);
  return {
    shape: String.fromCharCode(num(z.shape)),
    param1: num(z.param1),
    param2: num(z.param2),
    damageDecreaseStepPercent: num(z.damageDecreaseStepPercent),
    maxDamageDecreaseApplyCount: num(z.maxDamageDecreaseApplyCount),
  };
}

function effect(raw: unknown) {
  const e = sub(raw);
  return {
    effectId: num(e.actionId),
    diceNum: num(e.diceNum),
    diceSide: num(e.diceSide),
    value: num(e.value),
    duration: num(e.duration),
    delay: num(e.delay),
    random: num(e.random),
    group: num(e.group),
    order: num(e.order),
    dispellable: num(e.dispellable),
    targetId: num(e.targetId),
    targetMask: str(e.targetMask),
    triggers: str(e.triggers),
    zone: zone(e.zoneDescr),
    visibleInTooltip: effectVisibleInTooltip(e.m_flags),
    flags: num(e.m_flags),
  };
}

function level(raw: Raw) {
  return {
    id: num(raw.id),
    grade: num(raw.grade),
    minPlayerLevel: num(raw.minPlayerLevel),
    apCost: num(raw.apCost),
    minRange: num(raw.minRange),
    range: num(raw.range),
    ...spellLevelFlags(raw.m_flags),
    criticalHitProbability: num(raw.criticalHitProbability),
    minCastInterval: num(raw.minCastInterval),
    initialCooldown: num(raw.initialCooldown),
    globalCooldown: num(raw.globalCooldown),
    maxCastPerTurn: num(raw.maxCastPerTurn),
    maxCastPerTarget: num(raw.maxCastPerTarget),
    maxStack: num(raw.maxStack),
    statesCriterion: str(raw.statesCriterion),
    flags: num(raw.m_flags),
    effects: list(raw.effects).map(effect),
    criticalEffects: list(raw.criticalEffect).map(effect),
  };
}

export type GrimoireInput = {
  breeds: readonly Raw[];
  variants: readonly Raw[];
  spells: readonly Raw[];
  spellLevels: readonly Raw[];
  effects: readonly Raw[];
  states: readonly Raw[];
  monsters: readonly Raw[];
  companionSpells: readonly Raw[];
  /** Compagnons : leur sort de départ (`startingSpellLevelId`) est inclus. */
  companions: readonly Raw[];
  /** Modèle de description français d'un effet (`EffectData.id`). */
  templateOf: (effectId: number) => string | undefined;
};

export function buildGrimoire(input: GrimoireInput) {
  const spellById = new Map(input.spells.map((s) => [num(s.id), s]));
  const levelsBySpell = groupBy(input.spellLevels, (l) => num(l.spellId));
  const levelById = byId(input.spellLevels);
  const effectsOf = (spellId: number) =>
    (levelsBySpell.get(spellId) ?? []).flatMap((l) => [
      ...list(l.effects).map(sub),
      ...list(l.criticalEffect).map(sub),
    ]);

  const breedIds = new Set(input.breeds.map((b) => num(b.id)));
  const variants = input.variants.filter((v) => breedIds.has(num(v.breedId)));
  const roots = [
    ...variants.flatMap((v) => nums(v.spellIds)),
    ...input.breeds.flatMap((b) => nums(b.breedSpellsId)),
    ...input.companionSpells.map((c) => num(c.spellId)),
    ...input.companions.map((c) => num(levelById.get(num(c.startingSpellLevelId))?.spellId)),
  ].filter((id) => spellById.has(id));

  const castsOf = (spellId: number) =>
    effectsOf(spellId).flatMap((e) => {
      const cast = castOf(e, input.templateOf(num(e.actionId)));
      return cast && spellById.has(cast.spellId) ? [cast] : [];
    });
  const depth = castClosure(roots, castsOf);
  const included = [...depth.keys()].sort((a, b) => a - b);

  const spells = included.map((id) => {
    const s = spellById.get(id) as Raw;
    return {
      id,
      n: text(s.nameId),
      d: text(s.descriptionId),
      iconId: num(s.iconId),
      typeId: num(s.typeId),
      order: num(s.order),
      depth: depth.get(id) ?? 0,
      levels: (levelsBySpell.get(id) ?? [])
        .map(level)
        .sort((a, b) => a.grade - b.grade || a.id - b.id),
    };
  });

  const used = included.flatMap(effectsOf);
  const effectIds = new Set(used.map((e) => num(e.actionId)));
  const refs = { spell: new Set<number>(), state: new Set<number>(), monster: new Set<number>() };
  for (const e of used) {
    const ref = referenceOf(e, input.templateOf(num(e.actionId)));
    if (ref && ref.id > 0) refs[ref.kind].add(ref.id);
  }
  const named = (
    rows: readonly Raw[],
    ids: ReadonlySet<number>,
    skip: ReadonlySet<number> = new Set(),
  ) =>
    rows
      .filter((r) => ids.has(num(r.id)) && !skip.has(num(r.id)))
      .map((r) => ({ id: num(r.id), n: text(r.nameId) }))
      .sort((a, b) => a.id - b.id);

  const effects = input.effects
    .filter((e) => effectIds.has(num(e.id)))
    .map((e) => ({
      id: num(e.id),
      d: text(e.descriptionId),
      elementId: num(e.elementId),
      category: num(e.category),
      characteristic: num(e.characteristic),
      useDice: num(e.useDice) === 1,
      isInPercent: num(e.isInPercent) === 1,
      showInTooltip: num(e.showInTooltip) === 1,
      effectPriority: num(e.effectPriority),
    }))
    .sort((a, b) => a.id - b.id);

  const order = (id: number) => num(spellById.get(id)?.order);
  const breeds = [...input.breeds]
    .sort((a, b) => num(a.id) - num(b.id))
    .map((b) => {
      const id = num(b.id);
      return {
        id,
        n: text(b.shortNameId),
        d: text(b.descriptionId),
        heads: { male: `${id}0`, female: `${id}1` },
        variants: variants
          .filter((v) => num(v.breedId) === id)
          .map((v) => ({ id: num(v.id), spells: nums(v.spellIds).filter((s) => spellById.has(s)) }))
          .sort((x, y) => order(x.spells[0] ?? 0) - order(y.spells[0] ?? 0) || x.id - y.id),
      };
    });

  return {
    breeds,
    spells,
    effects,
    spellNames: named(input.spells, refs.spell, new Set(included)),
    states: named(input.states, refs.state),
    monsters: named(input.monsters, refs.monster),
    skippedVariantBreeds: [
      ...new Set(input.variants.map((v) => num(v.breedId)).filter((b) => !breedIds.has(b))),
    ].sort((a, b) => a - b),
  };
}
