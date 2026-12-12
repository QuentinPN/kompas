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
 * - `remote` : listes distantes de la session (`lists`, `loading`, `failed`, `dates` = `updatedAt`
 *   distant par guide) ; `cachedStatuses()` (catégories des guides téléchargés) ;
 *   `guideUpdateAvailable(id)` (version distante plus récente que la copie locale).
 * - `toast.text` : message de la fenêtre courante.
 *
 * Actions (toutes passent par la fenêtre principale, seul écrivain — voir sync.ts) :
 * - Réglages : `updateSettings(patch)` — l'opacité et la taille de police s'appliquent dans
 *   chaque fenêtre ; premier plan, boutons latéraux et raccourcis globaux sont appliqués par la
 *   fenêtre principale seulement.
 * - Profils : `addProfile(name)` → id, `renameProfile(id, name)`, `deleteProfile(id)` (jamais le
 *   dernier ; le profil actif supprimé passe au premier restant), `switchProfile(id)`,
 *   `importProfiles(imported)` (profils Ganymède fusionnés par nom), `updatePlayerStats(patch)`
 *   (fuite et retraits du profil actif, lus avec `playerStats(profile)` de storage/profiles.ts).
 * - Guides (fenêtre principale) : `downloadGuide(id)`, `updateGuide(id)`, `deleteGuide(id)`
 *   (onglets et progression conservés), `loadGuide(id)` (cache local, `null` si absent),
 *   `refreshCachedGuides()`. Remplacer un guide déjà téléchargé recale la progression de chaque
 *   profil sur les `id` d'étapes (voir guide_update.ts) et affiche un toast du changement.
 * - Listes distantes (fenêtre principale) : `loadStatus(status, force?)` ;
 *   `checkGuideUpdates()` charge les listes des guides téléchargés et, si `autoUpdateGuides`,
 *   les met à jour l'un après l'autre (au démarrage, puis à chaque liste chargée).
 * - Lecture : `openGuide(guideId, target?)` ouvre ou ramène l'onglet du guide, le rattache au
 *   profil actif (progression) et affiche le lecteur ; `forgetGuide(id)` le retire du profil ; `copyPosition(pos)` copie `/travel x y` (ou `[x,y]`) avec un toast ; `showToast(text)`.
 * - Presse-papiers : `copyWithToast(text, done)` copie et annonce (échec compris) ;
 *   `openLexicon()` (raccourci global) ouvre Outils → Lexique dans la fenêtre principale.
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
  copyWithToast,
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
  setChecklistItems,
  setStep,
  switchProfile,
  updatePlayerStats,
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
export {
  cachedStatuses,
  checkGuideUpdates,
  guideUpdateAvailable,
  loadStatus,
  remote,
  type RemoteStatus,
} from './remote.svelte';
export { showToast, toast } from './toast.svelte';
export { startDetachedWindow, startMainWindow } from './windows';
