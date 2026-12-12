import { text } from './i18n.ts';
import { num, type Raw } from './unity.ts';

export type LexiconSpec = {
  rows: readonly Raw[];
  /** Champ de l'id du nom (`nameId`, `shortNameId` pour les classes). */
  nameField?: string;
  /** Champ de l'image (`iconId`, `gfxId`…), à résoudre à l'exécution. */
  iconField?: string;
};

/** Entrées `{ id, n, icon? }` d'une catégorie, triées par id ; sans nom, l'entrée est écartée. */
export function buildLexicon({ rows, nameField = 'nameId', iconField }: LexiconSpec) {
  return rows
    .filter((r) => num(r[nameField]) > 0)
    .map((r) => ({
      id: num(r.id),
      n: text(r[nameField], true),
      ...(iconField ? { icon: num(r[iconField]) } : {}),
    }))
    .sort((a, b) => a.id - b.id);
}

/** Retire les entrées dont le nom est vide dans toutes les langues (après résolution). */
export function dropUnnamed<T extends { n: unknown }>(entries: readonly T[]): T[] {
  return entries.filter((e) =>
    Object.values((e.n ?? {}) as Record<string, string>).some((s) => s.trim() !== ''),
  );
}
