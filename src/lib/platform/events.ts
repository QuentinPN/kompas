import { isTauri } from '@tauri-apps/api/core';
import { emit, emitTo, listen } from '@tauri-apps/api/event';
import type { Intent, StateMessage, SyncTransport } from '../sync';
import { MAIN_WINDOW } from '../tabs';

// Seul point d'entrée vers les événements Tauri entre fenêtres (voir sync.ts) :
// `intent` (fenêtre détachée → principale) et `state:changed` (principale → toutes).
// Hors Tauri (navigateur, `pnpm dev`) il n'y a qu'une fenêtre : rien n'est envoyé.

const INTENT = 'intent';
const STATE_CHANGED = 'state:changed';

function subscribe<T>(event: string, cb: (payload: T) => void): () => void {
  if (!isTauri()) return () => {};
  let stopped = false;
  const pending = listen<T>(event, (e) => {
    if (!stopped) cb(e.payload);
  });
  return () => {
    stopped = true;
    void pending.then((un) => un()).catch(() => {});
  };
}

const report = (what: string) => (error: unknown) => console.error(what, error);

export const tauriTransport: SyncTransport = {
  sendIntent(intent: Intent) {
    if (isTauri())
      emitTo(MAIN_WINDOW, INTENT, intent).catch(report('Envoi d’intention impossible'));
  },
  onIntent: (cb) => subscribe<Intent>(INTENT, cb),
  broadcast(msg: StateMessage) {
    if (isTauri()) emit(STATE_CHANGED, msg).catch(report('Diffusion de l’état impossible'));
  },
  onState: (cb) => subscribe<StateMessage>(STATE_CHANGED, cb),
};
