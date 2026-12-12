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

/**
 * Index (0-based) de l'étape visée par un lien dans les étapes du guide cible : `stepId` fait foi,
 * puis le numéro 1-based, borné à la dernière étape. `null` si le lien ne désigne aucune étape.
 */
export function linkStepIndex(
  steps: readonly { id: number }[],
  target: Pick<GuideLink, 'stepId' | 'step'>,
): number | null {
  if (steps.length === 0) return null;
  if (target.stepId !== null) {
    const index = steps.findIndex((s) => s.id === target.stepId);
    if (index >= 0) return index;
  }
  return target.step === null ? null : Math.min(target.step, steps.length) - 1;
}

/**
 * Index (0-based) où atterrit l'ouverture d'un lien vers un autre guide : le lien ne fait jamais
 * reculer un guide déjà entamé, donc le plus avancé de l'étape courante et de l'étape visée. Sans
 * progression (`current` à 0), l'étape visée l'emporte. `null` si le lien ne désigne aucune étape.
 */
export function linkLandingIndex(
  steps: readonly { id: number }[],
  target: Pick<GuideLink, 'stepId' | 'step'>,
  current: number,
): number | null {
  const targetIndex = linkStepIndex(steps, target);
  return targetIndex === null ? null : Math.max(current, targetIndex);
}
