export type View = 'guides' | 'tools' | 'almanax' | 'hunt' | 'settings' | 'reader';

export const router = $state<{
  view: View;
  /** Outil ouvert dans l'onglet Outils (survit au changement d'onglet). */
  tool: string | null;
  /** Incrémenté pour demander à l'outil ouvert de placer le focus sur sa recherche. */
  focusRequest: number;
}>({ view: 'guides', tool: null, focusRequest: 0 });

export function navigate(view: View): void {
  router.view = view;
}

/** Affiche l'onglet Outils sur l'outil `id` et demande le focus sur sa recherche. */
export function openTool(id: string): void {
  router.view = 'tools';
  router.tool = id;
  router.focusRequest++;
}
