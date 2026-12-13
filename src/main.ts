import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';
import { navigate } from './lib/router.svelte';
import { app, startDetachedWindow, startMainWindow } from './lib/state';
import { runUpdateCheck } from './lib/state/updater.svelte';
import { parseDetachedHash, parseGhostHash } from './lib/tabs';
import Detached from './views/Detached.svelte';
import DragGhost from './views/DragGhost.svelte';

// Boutons latéraux de la souris (3 = précédent, 4 = suivant) : WebView2 naviguerait en arrière /
// en avant. Le hook Rust les transforme déjà en changement d'étape, la page se contente de les bloquer.
for (const type of ['mousedown', 'mouseup', 'auxclick'] as const) {
  window.addEventListener(
    type,
    (e) => {
      if (e.button === 3 || e.button === 4) e.preventDefault();
    },
    { capture: true },
  );
}

const target = document.getElementById('app');
if (!target) throw new Error('#app introuvable');

// Même page pour toutes les fenêtres : `#ghost=<titre>` est le fantôme d'un onglet glissé (aucun état
// à démarrer), `#detached=<tabId>` une fenêtre de guide détachée.
const ghostTitle = parseGhostHash(window.location.hash);
const detachedTabId = parseDetachedHash(window.location.hash);
if (ghostTitle !== null) {
  mount(DragGhost, { target, props: { title: ghostTitle } });
} else if (detachedTabId) {
  startDetachedWindow(detachedTabId);
  mount(Detached, { target, props: { tabId: detachedTabId } });
} else {
  mount(App, { target });
  startMainWindow()
    .then(() => {
      // Des onglets restaurés : on reprend la lecture là où elle s'était arrêtée.
      if (app.state.tabs.activeId) navigate('reader');
      // Une seule recherche au lancement, sans bruit si le réseau est indisponible.
      void runUpdateCheck({ silent: true });
    })
    .catch((error: unknown) => console.error('Démarrage impossible', error));
}
