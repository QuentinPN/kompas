export type GuideLink = {
  /** Identifiant du guide cible ; `0` = le guide courant. */
  guideId: number;
  /** Identifiant réel de l'étape cible ; `null` si le lien ne le précise pas (`stepid="0"`). */
  stepId: number | null;
  /**
   * Numéro d'étape 1-based dans le guide cible ; `null` si invalide. Il peut être périmé quand le
   * guide cible a été modifié : `stepId`, s'il est présent, fait foi.
   */
  step: number | null;
};

const INTEGER = /^\d{1,12}$/;

function positiveInt(raw: string | null): number | null {
  if (raw === null || !INTEGER.test(raw)) return null;
  const value = Number(raw);
  return value >= 1 ? value : null;
}

/**
 * Extrait la cible d'un `<span class="guide-step">` déjà assaini : `sanitizeStepHtml` recopie les
 * attributs serveur `guideid` / `stepid` / `stepnumber` vers des `data-*`.
 */
export function parseGuideLink(el: Element): GuideLink | null {
  const rawGuide = el.getAttribute('data-guide-id');
  if (rawGuide === null || !INTEGER.test(rawGuide)) return null;
  return {
    guideId: Number(rawGuide),
    stepId: positiveInt(el.getAttribute('data-step-id')),
    step: positiveInt(el.getAttribute('data-step-number')),
  };
}
