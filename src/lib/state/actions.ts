import type { ImportedProfile } from '../ganymede_import';
import { t } from '../i18n';
import { copyToClipboard } from '../platform/clipboard';
import { focusWindow } from '../platform/window';
import { copyText } from '../positions';
import { navigate, openTool } from '../router.svelte';
import type { SettingsPatch } from '../sync';
import { detachedLabel, findTab, MAIN_WINDOW, type LinkTarget } from '../tabs';
import type { Guide, PlayerStats, Pos, TabRef } from '../types';
import type { StepDirection } from '../step_keys';
import { app, dispatch, isControlled, isMainWindow, progressOf, settings } from './app.svelte';
import { loadGuide } from './guides.svelte';
import { showToast } from './toast.svelte';

// Actions des vues : chacune se traduit en intentions (voir sync.ts), utilisables depuis
// n'importe quelle fenêtre.

/** Identifiant d'onglet ou de profil, valide dans un label de fenêtre (`guide-<id>`). */
export function newId(): string {
  return crypto.randomUUID().replaceAll('-', '').slice(0, 12);
}

// --- Onglets ------------------------------------------------------------------------------------

/**
 * Ouvre un guide dans un onglet (ou ramène celui qui l'affiche déjà), à l'étape d'un lien si
 * `target` est fourni. Le guide n'a pas besoin d'être téléchargé : le lecteur le propose.
 */
export function openGuide(guideId: number, target?: LinkTarget): void {
  const detached = app.state.tabs.detached.find((tab) => tab.guideId === guideId);
  dispatch({ type: 'tab/open', guideId, tabId: newId(), target });
  if (detached) void focusWindow(detachedLabel(detached.id));
  else if (isMainWindow()) navigate('reader');
  else void focusWindow(MAIN_WINDOW);
}

/** Retire un guide du profil actif (il reste téléchargé). */
export const forgetGuide = (guideId: number) => dispatch({ type: 'guide/forget', guideId });

export const activateTab = (tabId: string) => dispatch({ type: 'tab/activate', tabId });
export const closeTab = (tabId: string) => dispatch({ type: 'tab/close', tabId });
export const closeOtherTabs = (tabId: string) => dispatch({ type: 'tab/closeOthers', tabId });
export const moveTab = (from: number, to: number) => dispatch({ type: 'tab/move', from, to });
export const duplicateTab = (tabId: string) =>
  dispatch({ type: 'tab/duplicate', tabId, newId: newId() });
/** Remet un onglet détaché dans la fenêtre principale (⤓). */
export const attachTab = (tabId: string) => dispatch({ type: 'tab/attach', tabId });

const detachPositions = new Map<string, { x: number; y: number }>();

/** Ouvre l'onglet dans sa propre fenêtre, au point `at` de l'écran (glisser hors de la fenêtre). */
export function detachTab(tabId: string, at?: { x: number; y: number }): void {
  if (at) detachPositions.set(tabId, at);
  dispatch({ type: 'tab/detach', tabId });
}

/** Position demandée pour la fenêtre détachée de l'onglet (lue une fois). */
export function takeDetachPosition(tabId: string): { x: number; y: number } | undefined {
  const at = detachPositions.get(tabId);
  detachPositions.delete(tabId);
  return at;
}

// --- Étapes -------------------------------------------------------------------------------------

/** Clic, défilement ou navigation dans un guide : il devient le guide contrôlé. */
export function interact(ref: TabRef | null): void {
  if (ref && !isControlled(ref)) dispatch({ type: 'controlled/interact', tab: ref });
}

export function moveStep(ref: TabRef | null, guide: Guide, delta: number): void {
  interact(ref);
  dispatch({ type: 'step/move', guideId: guide.id, delta, stepCount: guide.steps.length });
}

export function setStep(ref: TabRef | null, guide: Guide, index: number): void {
  interact(ref);
  dispatch({ type: 'step/set', guideId: guide.id, step: index, stepCount: guide.steps.length });
}

export function setCheck(guideId: number, stepIndex: number, index: number, value: boolean): void {
  dispatch({ type: 'check/set', guideId, stepIndex, index, value });
}

/** Copie `text` et l'annonce par `done` (un échec est annoncé aussi). */
export async function copyWithToast(text: string, done: string): Promise<void> {
  try {
    await copyToClipboard(text);
    showToast(done);
  } catch (error) {
    console.error(error);
    showToast(t('reader.copyFailed'));
  }
}

/** Copie une position (`/travel x y` ou `[x,y]` selon le réglage) et l'annonce. */
export async function copyPosition(pos: Pos): Promise<void> {
  const text = copyText(pos, settings().copyAsTravel);
  await copyWithToast(text, t('reader.copied', { text }));
}

/** Raccourci « Ouvrir le lexique » : fenêtre principale au premier plan, Outils → Lexique. */
export async function openLexicon(): Promise<void> {
  openTool('lexicon');
  await focusWindow(MAIN_WINDOW);
}

/** Guide contrôlé et son contenu, ou `null` si aucun guide n'est ouvert / téléchargé. */
async function controlledGuide(): Promise<{ ref: TabRef; guide: Guide } | null> {
  const ref = app.state.tabs.controlled;
  const tab = ref && findTab(app.state.tabs, ref.tabId);
  if (!ref || !tab) return null;
  const guide = await loadGuide(tab.guideId);
  return guide && guide.steps.length > 0 ? { ref, guide } : null;
}

/** Bouton latéral ou raccourci global : change l'étape du guide contrôlé, sinon rien. */
export async function globalStep(direction: StepDirection): Promise<void> {
  const target = await controlledGuide();
  if (!target) return;
  dispatch({
    type: 'step/global',
    tab: target.ref,
    guideId: target.guide.id,
    delta: direction === 'next' ? 1 : -1,
    stepCount: target.guide.steps.length,
  });
}

/** Raccourci « copier la position » : position de l'étape courante du guide contrôlé. */
export async function copyControlledPosition(): Promise<void> {
  const target = await controlledGuide();
  if (!target) return;
  const progress = progressOf(target.guide.id);
  const index = Math.min(progress?.currentStep ?? 0, target.guide.steps.length - 1);
  const step = target.guide.steps[index];
  if (step && step.x !== null && step.y !== null) await copyPosition({ x: step.x, y: step.y });
}

// --- Réglages et profils ------------------------------------------------------------------------

export const updateSettings = (patch: SettingsPatch) => dispatch({ type: 'settings/patch', patch });

/** Crée un profil et renvoie son identifiant (il ne devient pas actif). */
export function addProfile(name: string): string {
  const id = newId();
  dispatch({ type: 'profile/add', id, name });
  return id;
}

export const renameProfile = (id: string, name: string) =>
  dispatch({ type: 'profile/rename', id, name });
/** Sans effet sur le dernier profil restant. */
export const deleteProfile = (id: string) => dispatch({ type: 'profile/delete', id });
export const switchProfile = (id: string) => dispatch({ type: 'profile/switch', id });
/** Stats du profil actif pour l'outil Boss (entiers ≥ 0). */
export const updatePlayerStats = (stats: Partial<PlayerStats>) =>
  dispatch({ type: 'profile/stats', stats });
/** Tour du Monde : coche (`true`) ou décoche (`null`) des lignes du profil actif, en un seul envoi. */
export const setChecklistItems = (listId: string, keys: string[], value: true | null) =>
  dispatch({ type: 'checklist/set', listId, keys, value });
/** Fusionne des profils lus dans Ganymède (voir `mergeProfiles`). */
export const importProfiles = (profiles: ImportedProfile[]) =>
  dispatch({ type: 'profile/import', profiles });
