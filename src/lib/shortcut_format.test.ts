import { describe, expect, it } from 'vitest';
import { comboFromKeyboardEvent, conflictingAction, type KeyEventLike } from './shortcut_format';

const press = (code: string, mods: Partial<KeyEventLike> = {}): KeyEventLike => ({
  code,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...mods,
});

describe('comboFromKeyboardEvent', () => {
  it.each([
    ['Ctrl+Alt+Right', press('ArrowRight', { ctrlKey: true, altKey: true })],
    ['Ctrl+Alt+C', press('KeyC', { ctrlKey: true, altKey: true })],
    [
      'Ctrl+Alt+Shift+Super+5',
      press('Digit5', { metaKey: true, shiftKey: true, altKey: true, ctrlKey: true }),
    ],
    ['Alt+Numpad1', press('Numpad1', { altKey: true })],
    ['F8', press('F8')],
    ['Shift+F13', press('F13', { shiftKey: true })],
  ])('builds %s', (expected, event) => {
    expect(comboFromKeyboardEvent(event)).toBe(expected);
  });

  it.each([
    ['a modifier pressed alone', press('ControlLeft', { ctrlKey: true })],
    ['a plain letter that would hijack typing everywhere', press('KeyA')],
    ['Shift plus a letter without Ctrl/Alt/Super', press('KeyA', { shiftKey: true })],
    ['Shift plus a digit without Ctrl/Alt/Super', press('Digit1', { shiftKey: true })],
    ['an unknown key', press('MediaPlayPause', { ctrlKey: true })],
  ])('rejects %s', (_name, event) => {
    expect(comboFromKeyboardEvent(event)).toBeNull();
  });
});

describe('conflictingAction', () => {
  const shortcuts = { previous: 'Ctrl+Alt+Left', next: 'Ctrl+Alt+Right', copyPosition: null };

  it('finds another action already using the combo', () => {
    expect(conflictingAction(shortcuts, 'copyPosition', 'Ctrl+Alt+Left')).toBe('previous');
  });

  it('ignores the action being edited and unused combos', () => {
    expect(conflictingAction(shortcuts, 'previous', 'Ctrl+Alt+Left')).toBeNull();
    expect(conflictingAction(shortcuts, 'next', 'Ctrl+Alt+X')).toBeNull();
  });
});
