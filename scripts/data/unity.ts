// Lecture des dumps Unity publiés par dofusdude (dofus3-main) : chaque fichier est un
// `MonoBehaviour` dont `references.RefIds[]` porte les enregistrements (`{ rid, type, data }`).
// Les `rid` dépassent 2^53 et sont corrompus par `JSON.parse` : les jointures passent par
// `data.id`, sauf les effets d'objets, lus avec `parseDumpKeepingRids`.

export type Raw = Record<string, unknown>;

type RefId = { type?: { class?: unknown }; data?: unknown };

const isRecord = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Enregistrements d'un dump, filtrés sur les classes Unity données (`MonsterData`…). Un dump peut
 * contenir des objets imbriqués d'autres classes (`EffectInstanceDice` dans `items.json`).
 */
export function records(dump: unknown, classes: readonly string[]): Raw[] {
  const refs = isRecord(dump) && isRecord(dump.references) ? dump.references.RefIds : undefined;
  if (!Array.isArray(refs)) throw new Error('Not a dofusdude Unity dump: no references.RefIds');
  const wanted = new Set(classes);
  return (refs as RefId[]).flatMap((ref) =>
    typeof ref.type?.class === 'string' && wanted.has(ref.type.class) && isRecord(ref.data)
      ? [ref.data]
      : [],
  );
}

/**
 * Dump lu en gardant les `rid` intacts (en chaînes) : nécessaire pour suivre une référence comme
 * `possibleEffects: [{ rid }]` vers son `EffectInstanceDice`.
 */
export const parseDumpKeepingRids = (text: string): unknown =>
  JSON.parse(text.replace(/"rid":\s*(-?\d+)/g, '"rid":"$1"'));

/** Enregistrements des classes données, par `rid` (dump lu par `parseDumpKeepingRids`). */
export function recordsByRid(dump: unknown, classes: readonly string[]): Map<string, Raw> {
  const refs = isRecord(dump) && isRecord(dump.references) ? dump.references.RefIds : undefined;
  if (!Array.isArray(refs)) throw new Error('Not a dofusdude Unity dump: no references.RefIds');
  const wanted = new Set(classes);
  const byRid = new Map<string, Raw>();
  for (const ref of refs as (RefId & { rid?: unknown })[]) {
    if (typeof ref.rid !== 'string' || typeof ref.type?.class !== 'string') continue;
    if (wanted.has(ref.type.class) && isRecord(ref.data)) byRid.set(ref.rid, ref.data);
  }
  return byRid;
}

/** Tableau Unity (`{ Array: [...] }`) ou tableau simple ; vide sinon. */
export function list(v: unknown): unknown[] {
  if (Array.isArray(v)) return v;
  if (isRecord(v) && Array.isArray(v.Array)) return v.Array;
  return [];
}

/** Nombre ; certains ids de texte sont des chaînes (`shortNameId: "685"`). 0 si illisible. */
export function num(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

export const nums = (v: unknown): number[] => list(v).map(num);

export const str = (v: unknown): string => (typeof v === 'string' ? v : '');

export const sub = (v: unknown): Raw => (isRecord(v) ? v : {});

/** Index par `id`. */
export function byId<T extends Raw>(rows: readonly T[]): Map<number, T> {
  return new Map(rows.map((r) => [num(r.id), r]));
}

/** Lignes regroupées par clé, dans l'ordre d'origine. */
export function groupBy<T>(rows: readonly T[], key: (row: T) => number): Map<number, T[]> {
  const groups = new Map<number, T[]>();
  for (const row of rows) {
    const k = key(row);
    const group = groups.get(k);
    if (group) group.push(row);
    else groups.set(k, [row]);
  }
  return groups;
}

/** Bit `n` d'un champ `m_flags` (booléens empaquetés). */
export const bit = (flags: unknown, n: number): boolean => ((num(flags) >>> n) & 1) === 1;
