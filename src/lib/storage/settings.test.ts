import { describe, expect, it } from 'vitest';
import { createMemoryStore } from '../platform/store';
import { DEFAULT_SETTINGS, loadSettings, migrate, saveSettings } from './settings';

describe('migrate', () => {
  it.each([{}, null, undefined, 'junk', 42, []])('returns the defaults for %j', (raw) => {
    expect(migrate(raw)).toEqual(DEFAULT_SETTINGS);
  });

  it('has the specified defaults', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      alwaysOnTop: true,
      sideButtons: true,
      copyAsTravel: true,
      autoUpdateGuides: true,
      opacity: 0.92,
      shortcuts: {
        previous: 'Ctrl+Alt+Left',
        next: 'Ctrl+Alt+Right',
        copyPosition: 'Ctrl+Alt+C',
        openLexicon: null,
      },
      schemaVersion: 1,
    });
  });

  it('keeps valid stored values and fills the missing ones', () => {
    const s = migrate({ alwaysOnTop: false, opacity: 0.5, shortcuts: { next: 'Ctrl+Alt+N' } });
    expect(s.alwaysOnTop).toBe(false);
    expect(s.opacity).toBe(0.5);
    expect(s.shortcuts).toEqual({
      previous: 'Ctrl+Alt+Left',
      next: 'Ctrl+Alt+N',
      copyPosition: 'Ctrl+Alt+C',
      openLexicon: null,
    });
    expect(s.sideButtons).toBe(true);
  });

  it('keeps a shortcut the user cleared (null) instead of restoring the default', () => {
    expect(migrate({ shortcuts: { previous: null } }).shortcuts.previous).toBeNull();
  });

  it('clamps opacity into [0.3, 1] and defaults non-numbers', () => {
    expect(migrate({ opacity: 0 }).opacity).toBe(0.3);
    expect(migrate({ opacity: 5 }).opacity).toBe(1);
    expect(migrate({ opacity: 'x' }).opacity).toBe(DEFAULT_SETTINGS.opacity);
  });

  it('falls back to the default for an unsupported guide language', () => {
    expect(migrate({ guideLang: 'de' }).guideLang).toBe('fr');
    expect(migrate({ guideLang: 'pt' }).guideLang).toBe('pt');
  });

  it('discards values of the wrong type', () => {
    const s = migrate({ alwaysOnTop: 'yes', fontSize: 'xl', guideLang: 3 });
    expect(s).toEqual(DEFAULT_SETTINGS);
  });
});

describe('settings persistence', () => {
  it('round-trips through the store and survives a partial stored value', async () => {
    const store = createMemoryStore();
    expect(await loadSettings(store)).toEqual(DEFAULT_SETTINGS);
    await saveSettings(store, { ...DEFAULT_SETTINGS, fontSize: 'l', opacity: 0.6 });
    expect(await loadSettings(store)).toMatchObject({ fontSize: 'l', opacity: 0.6 });
    await store.set('settings', { fontSize: 's' });
    expect(await loadSettings(store)).toEqual({ ...DEFAULT_SETTINGS, fontSize: 's' });
  });
});
