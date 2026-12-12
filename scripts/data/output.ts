import { createHash } from 'node:crypto';

/**
 * Version du format des fichiers produits ; à incrémenter à tout changement incompatible. Le
 * workflow `data.yml` reconstruit le jeu de données quand elle change.
 */
export const SCHEMA = 1;

/** JSON compact aux clés triées : deux constructions des mêmes données donnent les mêmes octets. */
export function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    typeof v === 'object' && v !== null && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  );
}

export const sha256 = (data: Buffer | string): string =>
  createHash('sha256').update(data).digest('hex');
