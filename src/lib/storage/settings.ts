import type { FontSize, Settings } from '../types';
import type { KvStore } from '../platform/store';

export const MIN_OPACITY = 0.3;
const KEY = 'settings';
/** Langues des guides et du Lexique. */
export const LANGS = ['fr', 'en', 'es', 'pt'] as const;
export type Lang = (typeof LANGS)[number];
const FONT_SIZES: readonly FontSize[] = ['s', 'm', 'l'];

export const DEFAULT_SETTINGS: Settings = {
  alwaysOnTop: true,
  sideButtons: true,
  copyAsTravel: true,
  autoUpdateGuides: true,
  opacity: 0.92,
  fontSize: 'm',
  guideLang: 'fr',
  shortcuts: {
    previous: 'Ctrl+Alt+Left',
    next: 'Ctrl+Alt+Right',
    copyPosition: 'Ctrl+Alt+C',
    // Sans défaut : une combinaison choisie d'office risquerait de voler un raccourci de Dofus.
    openLexicon: null,
  },
  activeProfileId: 'default',
  schemaVersion: 1,
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const nonEmptyString = (v: unknown, fallback: string) =>
  typeof v === 'string' && v !== '' ? v : fallback;
/** Un raccourci vidé par l'utilisateur est `null` : on le garde, on ne remet pas le défaut. */
const shortcut = (v: unknown, fallback: string | null) =>
  v === null || typeof v === 'string' ? v : fallback;

/** Complète/valide une valeur stockée (absente, ancienne ou partielle) en `Settings` complets. */
export function migrate(raw: unknown): Settings {
  const d = DEFAULT_SETTINGS;
  const r = isRecord(raw) ? raw : {};
  const sc = isRecord(r.shortcuts) ? r.shortcuts : {};
  const opacity =
    typeof r.opacity === 'number' && !Number.isNaN(r.opacity)
      ? Math.min(1, Math.max(MIN_OPACITY, r.opacity))
      : d.opacity;
  return {
    alwaysOnTop: bool(r.alwaysOnTop, d.alwaysOnTop),
    sideButtons: bool(r.sideButtons, d.sideButtons),
    copyAsTravel: bool(r.copyAsTravel, d.copyAsTravel),
    autoUpdateGuides: bool(r.autoUpdateGuides, d.autoUpdateGuides),
    opacity,
    fontSize: FONT_SIZES.find((f) => f === r.fontSize) ?? d.fontSize,
    guideLang: LANGS.find((l) => l === r.guideLang) ?? d.guideLang,
    shortcuts: {
      previous: shortcut(sc.previous, d.shortcuts.previous),
      next: shortcut(sc.next, d.shortcuts.next),
      copyPosition: shortcut(sc.copyPosition, d.shortcuts.copyPosition),
      openLexicon: shortcut(sc.openLexicon, d.shortcuts.openLexicon),
    },
    activeProfileId: nonEmptyString(r.activeProfileId, d.activeProfileId),
    schemaVersion: 1,
  };
}

export async function loadSettings(store: KvStore): Promise<Settings> {
  return migrate(await store.get<unknown>(KEY));
}

export async function saveSettings(store: KvStore, settings: Settings): Promise<void> {
  await store.set(KEY, settings);
}
