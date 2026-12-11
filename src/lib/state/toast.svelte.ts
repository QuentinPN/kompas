// Toast de la fenêtre courante : un seul message à la fois, remplacé par le suivant.

const DURATION_MS = 1800;

class ToastState {
  text = $state<string | null>(null);
  /** Change à chaque message, pour rejouer l'animation même si le texte est identique. */
  key = $state(0);
}

export const toast = new ToastState();

let timer: ReturnType<typeof setTimeout> | undefined;

export function showToast(text: string): void {
  toast.text = text;
  toast.key += 1;
  clearTimeout(timer);
  timer = setTimeout(() => (toast.text = null), DURATION_MS);
}
