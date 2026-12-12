import { renderSpell, type Grimoire, type Spell } from './grimoire';

// Compagnons du jeu de données (`companions.json`, voir scripts/data/companions.ts). Leurs sorts
// sont dans `grimoire.json` et rendus comme au Grimoire.

type SpellRef = { spellId: number; grade: number };

/** `img` : chemin dans `images.tar`. */
export type Companion = {
  id: number;
  name: string;
  description: string;
  img: string | null;
  /** Sort initial et son rang, `null` sans sort initial. */
  startingSpell: SpellRef | null;
  spellIds: number[];
};

/** Sort initial (au rang donné par le compagnon) et sorts du compagnon, au plus haut rang. */
export type CompanionSpells = { initial: Spell | null; spells: Spell[] };

type Raw = Record<string, unknown>;

const isRecord = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const frText = (v: unknown): string => (isRecord(v) && typeof v.fr === 'string' ? v.fr.trim() : '');

function toCompanion(raw: unknown): Companion | null {
  if (!isRecord(raw) || typeof raw.id !== 'number') return null;
  const name = frText(raw.n);
  if (name === '') return null;
  const start = isRecord(raw.startingSpell) ? raw.startingSpell : null;
  return {
    id: raw.id,
    name,
    description: frText(raw.d),
    img: typeof raw.img === 'string' && raw.img !== '' ? raw.img : null,
    startingSpell:
      start && typeof start.spellId === 'number' && typeof start.grade === 'number'
        ? { spellId: start.spellId, grade: start.grade }
        : null,
    spellIds: (Array.isArray(raw.spells) ? raw.spells : []).flatMap((s) =>
      isRecord(s) && typeof s.spellId === 'number' ? [s.spellId] : [],
    ),
  };
}

/** Compagnons de `companions.json` (`{ companions: [...] }`), dans l'ordre du jeu (id). */
export function toCompanions(file: unknown): Companion[] {
  const list = isRecord(file) && Array.isArray(file.companions) ? file.companions : [];
  return list.map(toCompanion).filter((c): c is Companion => c !== null);
}

export function companionSpells(grimoire: Grimoire, companion: Companion): CompanionSpells {
  const start = companion.startingSpell;
  return {
    initial: start ? renderSpell(grimoire, start.spellId, start.grade) : null,
    spells: companion.spellIds.flatMap((id) => renderSpell(grimoire, id) ?? []),
  };
}
