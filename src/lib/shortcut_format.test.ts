import { describe, expect, it } from 'vitest';
import { comboFromKeyboardEvent, type KeyEventLike } from './shortcut_format';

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
    ['an unknown key', press('MediaPlayPause', { ctrlKey: true })],
  ])('rejects %s', (_name, event) => {
    expect(comboFromKeyboardEvent(event)).toBeNull();
  });
});
