export type StepDirection = 'next' | 'previous';

// Ces éléments utilisent déjà ← / → : la touche leur revient.
const EDITING = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
const ARROW_WIDGETS = ['tab', 'slider', 'textbox', 'combobox', 'menuitem', 'option']
  .map((role) => `[role="${role}"]`)
  .join(', ');
const OPEN_OVERLAYS = '[role="dialog"], [role="alertdialog"], [role="menu"], dialog[open]';

/** Direction d'étape demandée par ← / → dans une vue de guide, ou `null` si la touche ne la concerne pas. */
export function stepDirectionFromKey(e: KeyboardEvent): StepDirection | null {
  const direction = e.key === 'ArrowLeft' ? 'previous' : e.key === 'ArrowRight' ? 'next' : null;
  if (direction === null) return null;
  if (e.defaultPrevented || e.repeat) return null;
  if (e.ctrlKey || e.altKey || e.shiftKey || e.metaKey) return null;

  const target = e.target instanceof Element ? e.target : null;
  if (target?.closest(EDITING) || target?.closest(ARROW_WIDGETS)) return null;

  const doc = target?.ownerDocument ?? document;
  if (doc.querySelector(OPEN_OVERLAYS)) return null;
  return direction;
}
