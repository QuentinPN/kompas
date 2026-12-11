import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';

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

mount(App, { target });
