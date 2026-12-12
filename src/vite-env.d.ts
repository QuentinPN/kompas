/// <reference types="svelte" />
/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Développement seulement : dossier du jeu de données à la place de la release `data`. */
  readonly VITE_KOMPAS_DATA_URL?: string;
}
