// État de la mise à jour de l'application, partagé par la bannière et les réglages (fenêtre principale).

import { checkForUpdate, installUpdate } from '../platform/updater';

export type UpdateStatus = 'idle' | 'checking' | 'upToDate' | 'available' | 'installing' | 'error';

class UpdaterState {
  status = $state<UpdateStatus>('idle');
  version = $state<string | null>(null);
  /** Avancement du téléchargement en %, `null` tant que la taille est inconnue. */
  percent = $state<number | null>(null);
  /** La bannière a été fermée : la mise à jour reste proposée dans les réglages. */
  dismissed = $state(false);
}

export const updater = new UpdaterState();

/**
 * Cherche une mise à jour. `silent` (au lancement) : hors ligne ou erreur, l'état reste inchangé
 * au lieu de passer en erreur.
 */
export async function runUpdateCheck({ silent = false } = {}): Promise<void> {
  if (updater.status === 'checking' || updater.status === 'installing') return;
  const previous = updater.status;
  updater.status = 'checking';
  try {
    const info = await checkForUpdate();
    updater.version = info?.version ?? null;
    updater.status = info ? 'available' : 'upToDate';
  } catch (error) {
    console.warn('Recherche de mise à jour impossible', error);
    updater.status = silent ? previous : 'error';
  }
}

/** Télécharge, installe et relance ; en cas d'échec l'état passe à `error`. */
export async function installAvailableUpdate(): Promise<void> {
  if (updater.status !== 'available') return;
  updater.status = 'installing';
  updater.percent = null;
  try {
    await installUpdate((downloaded, total) => {
      updater.percent = total ? Math.min(100, Math.round((downloaded / total) * 100)) : null;
    });
  } catch (error) {
    console.warn('Installation de la mise à jour impossible', error);
    updater.status = 'error';
  }
}
