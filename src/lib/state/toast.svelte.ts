// Toast de la fenêtre courante : un seul message à la fois, remplacé par le suivant.

const DURATION_MS = 1800;

class ToastState {
  text = $state<string | null>(null);
  /** Change à chaque message, pour rejouer l'animation même si le texte est identique. */
  key = $state(0);
}

export const toast = new ToastState();

let timer: ReturnType<typeof setTimeout> | undefined;
type Pending = { text: string; durationMs: number; warning: boolean };
/** Un avertissement affiché n'est pas remplacé : les messages suivants attendent derrière lui. */
let showingWarning = false;
const queue: Pending[] = [];

function display({ text, durationMs, warning }: Pending): void {
  toast.text = text;
  toast.key += 1;
  showingWarning = warning;
  clearTimeout(timer);
  timer = setTimeout(() => {
    const next = queue.shift();
    if (next) return display(next);
    toast.text = null;
    showingWarning = false;
  }, durationMs);
}

/** `durationMs` : plus long pour un message à lire en entier ; `warning` : à lire avant tout autre. */
export function showToast(text: string, durationMs = DURATION_MS, warning = false): void {
  const next = { text, durationMs, warning };
  if (!showingWarning) return display(next);
  // Les messages ordinaires en attente se remplacent entre eux ; les avertissements restent tous.
  if (!warning && queue.length && !queue.at(-1)?.warning) queue[queue.length - 1] = next;
  else queue.push(next);
}
