/**
 * État applicatif partagé par toutes les vues (modules Svelte 5 à runes).
 *
 * Lecture (réactive dans un composant ou un `$derived`) :
 * - `app.state` : `{ settings, profiles, tabs }` (voir `AppState` dans sync.ts) ; `app.ready` ;
 *   `app.shortcutFailures` (raccourcis globaux refusés par le système).
 * - `settings()`, `activeProfile()`, `progressOf(guideId)` (progression du profil actif),
 *   `tabsState()`, `openGuideCount()`, `isControlled(ref)`.
 * - `guides.cached` : guides téléchargés (métadonnées + `stepCount`, triés par nom) ;
 *   `guides.loaded` (guides complets chargés) ; `guides.downloading` (ids en cours).
 *   `isCached(id)`, `guideName(id)`, `hasUpdate(id, remoteUpdatedAt)`.
 * - `toast.text` : message de la fenêtre courante.
 *
 * Actions (toutes passent par la fenêtre principale, seul écrivain — voir sync.ts) :
 * - Réglages : `updateSettings(patch)` — l'opacité et la taille de police s'appliquent dans
 *   chaque fenêtre ; premier plan, boutons latéraux et raccourcis globaux sont appliqués par la
 *   fenêtre principale seulement.
 * - Profils : `addProfile(name)` → id, `renameProfile(id, name)`, `deleteProfile(id)` (jamais le
 *   dernier ; le profil actif supprimé passe au premier restant), `switchProfile(id)`,
 *   `importProfiles(imported)` (profils Ganymède fusionnés par nom).
 * - Guides (fenêtre principale) : `downloadGuide(id)`, `updateGuide(id)`, `deleteGuide(id)`
 *   (onglets et progression conservés), `loadGuide(id)` (cache local, `null` si absent),
 *   `refreshCachedGuides()`.
 * - Lecture : `openGuide(guideId, target?)` ouvre ou ramène l'onglet du guide, le rattache au
 *   profil actif (progression) et affiche le lecteur ; `forgetGuide(id)` le retire du profil ; `copyPosition(pos)` copie `/travel x y` (ou `[x,y]`) avec un toast ; `showToast(text)`.
 * - Onglets et étapes (utilisés par le lecteur) : `activateTab`, `closeTab`, `closeOtherTabs`,
 *   `moveTab`, `duplicateTab`, `detachTab`, `attachTab`, `interact`, `moveStep`, `setStep`,
 *   `setCheck`, `globalStep`.
 *
 * Démarrage : `startMainWindow()` / `startDetachedWindow(tabId)` (appelés par main.ts).
 */
export {
  activeProfile,
  app,
  dispatch,
  isControlled,
  isMainWindow,
  openGuideCount,
  progressOf,
  settings,
  tabRef,
  tabsState,
} from './app.svelte';
export {
  activateTab,
  addProfile,
  attachTab,
  closeOtherTabs,
  closeTab,
  copyPosition,
  deleteProfile,
  detachTab,
  duplicateTab,
  forgetGuide,
  globalStep,
  importProfiles,
  interact,
  moveStep,
  moveTab,
  openGuide,
  renameProfile,
  setCheck,
  setStep,
  switchProfile,
  updateSettings,
} from './actions';
export {
  deleteGuide,
  downloadGuide,
  guideName,
  guides,
  hasUpdate,
  isCached,
  loadGuide,
  refreshCachedGuides,
  updateGuide,
  type CachedGuideMeta,
} from './guides.svelte';
export { showToast, toast } from './toast.svelte';
export { startDetachedWindow, startMainWindow } from './windows';
