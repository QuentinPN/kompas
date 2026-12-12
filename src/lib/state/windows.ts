import {
  onStepEvent,
  registerStepShortcuts,
  setSideButtonsEnabled,
} from '../platform/global_input';
import {
  createGuideWindow,
  destroyWindow,
  exitApp,
  focusWindow,
  onCloseRequested,
  onFocused,
  setAlwaysOnTop,
} from '../platform/window';
import { purgeDofusdbCache } from '../data_source';
import { startGameData } from '../game_data/state.svelte';
import { diffSteps, updateNotice, type StepDiff } from '../guide_update';
import { t } from '../i18n';
import { report } from '../report';
import { navigate } from '../router.svelte';
import type { AppState } from '../sync';
import { getProgress } from '../storage/profiles';
import { detachedLabel, MAIN_WINDOW } from '../tabs';
import type { Guide } from '../types';
import { copyControlledPosition, globalStep, openLexicon, takeDetachPosition } from './actions';
import { app, dispatch, initDetachedState, initMainState } from './app.svelte';
import { guideName, onGuideReplaced, onGuidesChange, refreshCachedGuides } from './guides.svelte';
import { checkGuideUpdates } from './remote.svelte';
import { showToast } from './toast.svelte';

// Démarrage des fenêtres. La fenêtre principale est l'application (design §9) : elle seule
// enregistre les raccourcis globaux, applique les réglages système, ouvre / ferme les fenêtres
// détachées et, à sa fermeture, quitte l'application en gardant les onglets détachés pour le
// prochain lancement.

/** Boutons latéraux : reçus par toutes les fenêtres, seule celle du guide contrôlé agit. */
function listenSideButtons(): () => void {
  return onStepEvent((direction) => {
    if (app.state.tabs.controlled?.windowLabel === app.windowLabel) void globalStep(direction);
  });
}

/** Ouvre et ferme les fenêtres détachées pour qu'elles suivent `tabs.detached`. */
function createDetachedWindows() {
  const open = new Set<string>();
  // Opérations enchaînées par label : une fenêtre est détruite avant qu'un label soit réutilisé.
  const queues = new Map<string, Promise<void>>();
  const enqueue = (label: string, op: () => Promise<void>) => {
    const next = (queues.get(label) ?? Promise.resolve()).then(op).catch(report(label));
    queues.set(label, next);
  };

  return (state: AppState) => {
    const wanted = new Map(state.tabs.detached.map((tab) => [detachedLabel(tab.id), tab]));
    for (const [label, tab] of wanted) {
      if (open.has(label)) continue;
      open.add(label);
      enqueue(label, () =>
        createGuideWindow({
          label,
          url: `index.html#detached=${tab.id}`,
          title: guideName(tab.guideId) ?? 'Kompas',
          alwaysOnTop: state.settings.alwaysOnTop,
          at: takeDetachPosition(tab.id),
        }).catch((error: unknown) => {
          // Fenêtre impossible à créer : l'onglet revient dans la fenêtre principale.
          console.error(error);
          open.delete(label);
          dispatch({ type: 'tab/attach', tabId: tab.id });
        }),
      );
    }
    for (const label of [...open]) {
      if (wanted.has(label)) continue;
      open.delete(label);
      enqueue(label, () => destroyWindow(label));
    }
  };
}

const UPDATE_TOAST_MS = 4000;
const REBUILT_TOAST_MS = 8000;

/** Toast après la mise à jour d'un guide ; `hadProgress` : un profil au moins y avait avancé. */
function showUpdateToast(name: string, diff: StepDiff, hadProgress: boolean): void {
  const notice = updateNotice(diff, hadProgress);
  if (notice === 'rebuilt') {
    showToast(t('guideUpdate.rebuilt', { name }), REBUILT_TOAST_MS, true);
    return;
  }
  const counts = { added: diff.added, removed: diff.removed, changed: diff.changed };
  const details = Object.entries(counts)
    .filter(([, n]) => n > 0)
    .map(([part, n]) => t(`guideUpdate.${part}`, { n }))
    .join(', ');
  const keys = {
    plain: 'guideUpdate.done',
    details: 'guideUpdate.doneDetails',
    remapped: 'guideUpdate.doneRemapped',
  } as const;
  showToast(t(keys[notice], { name, details }), UPDATE_TOAST_MS);
}

export async function startMainWindow(): Promise<void> {
  // Réponses DofusDB mises en cache par les versions précédentes : supprimées, sans bloquer le démarrage.
  purgeDofusdbCache().catch(report('Cache DofusDB'));
  // Jeu de données du jeu : version locale, puis vérification de la release (et toutes les 24 h).
  startGameData().catch(report('Données du jeu'));
  const syncDetachedWindows = createDetachedWindows();
  let shortcuts = '';
  const shortcutHandlers = {
    previous: () => void globalStep('previous'),
    next: () => void globalStep('next'),
    copyPosition: () => void copyControlledPosition(),
    openLexicon: () => void openLexicon().catch(report('Lexique')),
  };

  const main = await initMainState((next, prev, cause) => {
    const s = next.settings;
    if (!prev || prev.settings.alwaysOnTop !== s.alwaysOnTop) {
      setAlwaysOnTop(s.alwaysOnTop).catch(report('Premier plan'));
    }
    if (!prev || prev.settings.sideButtons !== s.sideButtons) {
      setSideButtonsEnabled(s.sideButtons).catch(report('Boutons latéraux'));
    }
    const combos = JSON.stringify(s.shortcuts);
    if (combos !== shortcuts) {
      shortcuts = combos;
      registerStepShortcuts(s.shortcuts, shortcutHandlers)
        .then((failed) => (app.shortcutFailures = failed))
        .catch(report('Raccourcis globaux'));
    }
    if (!prev || prev.tabs.detached !== next.tabs.detached) syncDetachedWindows(next);
    if (prev && !prev.settings.autoUpdateGuides && s.autoUpdateGuides) checkGuideUpdates();
    // Onglet remis (⤓) ou lien ouvert depuis une fenêtre détachée : on le montre ici.
    const activeId = next.tabs.activeId;
    if (cause?.remote && activeId !== null && activeId !== prev?.tabs.activeId) {
      navigate('reader');
      focusWindow(MAIN_WINDOW).catch(report('Focus'));
    }
  });

  // Guide remplacé par une nouvelle version : la progression de chaque profil suit ses étapes.
  onGuideReplaced((previous: Guide, guide: Guide) => {
    const hadProgress = main.state().profiles.some((p) => {
      const progress = getProgress(p, guide.id);
      return (
        !!progress &&
        (progress.currentStep > 0 || Object.values(progress.checked).some((c) => c.length))
      );
    });
    const ids = (g: Guide) => g.steps.map(({ id }) => ({ id }));
    main.dispatch({
      type: 'guide/remap',
      guideId: guide.id,
      oldSteps: ids(previous),
      newSteps: ids(guide),
    });
    showUpdateToast(guide.name, diffSteps(previous.steps, guide.steps), hadProgress);
  });
  refreshCachedGuides().then(checkGuideUpdates).catch(report('Guides téléchargés'));
  // Le cache des guides n'est pas dans l'état partagé : on rediffuse l'état pour annoncer sa version.
  onGuidesChange(() => main.dispatch({ type: 'sync/hello' }));
  listenSideButtons();
  onCloseRequested(async () => {
    // Plus aucune intention : les onglets détachés restent enregistrés comme tels.
    main.stop();
    await main.flush();
    await exitApp();
  });
}

export function startDetachedWindow(tabId: string): void {
  initDetachedState();
  listenSideButtons();
  const ref = () => ({ windowLabel: app.windowLabel, tabId });
  onFocused(() => dispatch({ type: 'controlled/focusWindow', tab: ref() }));
  // ✕ système ou Alt+F4 : l'onglet est fermé, la fenêtre principale détruit la fenêtre.
  onCloseRequested(() => dispatch({ type: 'tab/close', tabId }));
}
