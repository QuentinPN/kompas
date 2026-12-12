import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { register, unregister } from '@tauri-apps/plugin-global-shortcut';
import type { StepDirection } from '../step_keys';

// Seul point d'entrée vers les entrées globales : raccourcis système (plugin global-shortcut) et
// boutons latéraux de la souris (hook Windows côté Rust, événements `step:previous` / `step:next`).
// Hors Tauri, tout est sans effet.

export type Unlisten = () => void;

/** Combinaisons au format accélérateur Tauri (`Ctrl+Alt+Right`), `null` = désactivé. Même forme que `Settings['shortcuts']`. */
export type StepShortcuts = {
  previous: string | null;
  next: string | null;
  copyPosition: string | null;
  openLexicon: string | null;
};

export type ShortcutHandlers = Record<keyof StepShortcuts, () => void>;

let registered: string[] = [];
// Les appels sont enchaînés : deux enregistrements simultanés laisseraient un ancien raccourci actif.
let queue: Promise<unknown> = Promise.resolve();

function serialized<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => {});
  return run;
}

/**
 * Enregistre les raccourcis globaux non vides, en remplaçant ceux de l'appel précédent.
 * Un raccourci refusé (déjà pris par une autre application, combinaison invalide) n'empêche pas
 * les autres ; la promesse renvoie la liste des combinaisons refusées.
 */
export function registerStepShortcuts(
  s: StepShortcuts,
  handlers: ShortcutHandlers,
): Promise<string[]> {
  if (!isTauri()) return Promise.resolve([]);
  return serialized(() => replaceShortcuts(s, handlers));
}

async function replaceShortcuts(s: StepShortcuts, handlers: ShortcutHandlers): Promise<string[]> {
  await unregisterRegistered();

  const failed: string[] = [];
  for (const action of Object.keys(handlers) as (keyof StepShortcuts)[]) {
    const combo = s[action]?.trim();
    if (!combo) continue;
    try {
      await register(combo, (event) => {
        if (event.state === 'Pressed') handlers[action]();
      });
      registered.push(combo);
    } catch (err) {
      console.warn(`Raccourci global refusé : ${combo}`, err);
      failed.push(combo);
    }
  }
  return failed;
}

export function unregisterStepShortcuts(): Promise<void> {
  if (!isTauri()) return Promise.resolve();
  return serialized(unregisterRegistered);
}

async function unregisterRegistered(): Promise<void> {
  if (registered.length === 0) return;
  const combos = registered;
  registered = [];
  await unregister(combos).catch((err: unknown) => {
    console.warn('Désenregistrement des raccourcis globaux impossible', err);
  });
}

/** Écoute les boutons latéraux de la souris (émis vers toutes les fenêtres par le hook Rust). */
export function onStepEvent(cb: (d: StepDirection) => void): Unlisten {
  if (!isTauri()) return () => {};
  let stopped = false;
  const pending = (['previous', 'next'] as const).map((d) =>
    listen<null>(`step:${d}`, () => {
      if (!stopped) cb(d);
    }),
  );
  return () => {
    stopped = true;
    for (const p of pending) void p.then((un) => un()).catch(() => {});
  };
}

/** Active ou coupe les boutons latéraux de la souris (réglage « Boutons latéraux »). */
export async function setSideButtonsEnabled(enabled: boolean): Promise<void> {
  if (!isTauri()) return;
  await invoke('set_side_buttons_enabled', { enabled });
}
