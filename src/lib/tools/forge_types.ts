// Types partagés par le pipeline (scripts/data/forge.ts) et l'application (forge.ts) : table du
// modèle (forge_data.json) et tailles de rune de `forge.json`. Types seulement : le pipeline
// l'importe sans rien exécuter.

export type RuneSize = 'ba' | 'pa' | 'ra';
export type Bucket = 'f<80' | 'f80-95' | 'f>=95' | 'depasse' | 'sans_max';

/** Caractéristique de la table : clé d'Assistant Forge, ids du jeu, poids d'un point, over maximal, bonus de rune attendus. */
export type ForgeTableStat = {
  key: string;
  c: number[];
  weight: number;
  overMax: number;
  runes: number[];
};

/** Exo proposée ; `chanceSc` : chance de succès critique documentée, `null` sinon. */
export type ForgeTableExo = { key: string; c: number; chanceSc: number | null };

/** Contenu de forge_data.json. */
export type ForgeTable = {
  source: string;
  cases: Record<Bucket, [number, number, number]>;
  overWeightCap: number;
  stats: ForgeTableStat[];
  exo: ForgeTableExo[];
};
