import type { GuideProgress, GuideStep } from './types';

// Mise à jour d'un guide : les étapes sont reconnues par leur `id`, stable d'une version à
// l'autre, alors que la progression est enregistrée par index. Sans recalage, une étape ajoutée
// ou retirée décalerait la position et les cases cochées.

export type StepDiff = {
  added: number;
  removed: number;
  changed: number;
  /** Aucune étape en commun : la progression ne peut pas être recalée (voir `remapProgress`). */
  rebuilt: boolean;
};

type StepId = Pick<GuideStep, 'id'>;

/** Guide reconstruit : les deux versions ont des étapes, mais aucune en commun. */
function isRebuilt(oldSteps: readonly StepId[], newSteps: readonly StepId[]): boolean {
  const after = new Set(newSteps.map((s) => s.id));
  return oldSteps.length > 0 && newSteps.length > 0 && !oldSteps.some((s) => after.has(s.id));
}

const sameContent = (a: GuideStep, b: GuideStep) =>
  a.html === b.html && a.name === b.name && a.map === b.map && a.x === b.x && a.y === b.y;

/** Étapes ajoutées, retirées et modifiées (même `id`, contenu différent) entre deux versions. */
export function diffSteps(
  oldSteps: readonly GuideStep[],
  newSteps: readonly GuideStep[],
): StepDiff {
  const before = new Map(oldSteps.map((s) => [s.id, s]));
  const after = new Set(newSteps.map((s) => s.id));
  let added = 0;
  let changed = 0;
  for (const step of newSteps) {
    const previous = before.get(step.id);
    if (!previous) added++;
    else if (!sameContent(previous, step)) changed++;
  }
  const removed = oldSteps.filter((s) => !after.has(s.id)).length;
  return { added, removed, changed, rebuilt: isRebuilt(oldSteps, newSteps) };
}

/** Index de la première occurrence de chaque `id`. */
function indexById(steps: readonly StepId[]): Map<number, number> {
  const map = new Map<number, number>();
  steps.forEach((s, i) => {
    if (!map.has(s.id)) map.set(s.id, i);
  });
  return map;
}

const clamp = (i: number, length: number) => Math.min(Math.max(i, 0), Math.max(length - 1, 0));

/**
 * Progression recalée sur la nouvelle version : l'étape courante reste la même étape (si elle a
 * disparu, la suivante qui subsiste, sinon la précédente, sinon la première) et chaque case
 * cochée suit son étape ; celles des étapes retirées sont abandonnées. Si les deux versions n'ont
 * aucune étape en commun (guide reconstruit), les index sont gardés, bornés à la nouvelle
 * longueur. Ne modifie pas `progress`.
 */
export function remapProgress(
  progress: GuideProgress,
  oldSteps: readonly StepId[],
  newSteps: readonly StepId[],
): GuideProgress {
  const newIndex = indexById(newSteps);
  const checkedEntries = Object.entries(progress.checked).map(
    ([key, boxes]) => [Number(key), boxes] as const,
  );

  if (!oldSteps.some((s) => newIndex.has(s.id))) {
    const checked = Object.fromEntries(
      checkedEntries.filter(([i]) => i >= 0 && i < newSteps.length).map(([i, b]) => [i, [...b]]),
    );
    return {
      ...progress,
      currentStep: clamp(progress.currentStep, newSteps.length),
      checked,
    };
  }

  const at = (oldIndex: number) => {
    const id = oldSteps[oldIndex]?.id;
    return id === undefined ? undefined : newIndex.get(id);
  };
  const current = clamp(progress.currentStep, oldSteps.length);
  let currentStep: number | undefined = at(current);
  for (let i = current + 1; currentStep === undefined && i < oldSteps.length; i++) {
    currentStep = at(i);
  }
  for (let i = current - 1; currentStep === undefined && i >= 0; i--) currentStep = at(i);

  const checked: Record<number, number[]> = {};
  for (const [oldIndex, boxes] of checkedEntries) {
    const target = at(oldIndex);
    if (target !== undefined) checked[target] = [...boxes];
  }
  return {
    ...progress,
    currentStep: clamp(currentStep ?? 0, newSteps.length),
    checked,
  };
}

/**
 * Message à afficher après une mise à jour : `rebuilt` si la progression d'un profil n'a pas pu
 * être recalée (guide reconstruit), `remapped` si des étapes ajoutées ou retirées l'ont décalée,
 * `details` pour des changements sans effet sur la progression, `plain` si aucune étape n'a changé.
 */
export function updateNotice(
  diff: StepDiff,
  hadProgress: boolean,
): 'rebuilt' | 'remapped' | 'details' | 'plain' {
  if (diff.rebuilt && hadProgress) return 'rebuilt';
  if (diff.added === 0 && diff.removed === 0 && diff.changed === 0) return 'plain';
  return hadProgress && (diff.added > 0 || diff.removed > 0) ? 'remapped' : 'details';
}
