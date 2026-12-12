import { afterEach, describe, expect, it } from 'vitest';
import { stepDirectionFromKey } from './step_keys';

afterEach(() => {
  document.body.innerHTML = '';
});

/** Dispatches a keydown on `target` and returns what the handler decides at the window level. */
function press(
  target: EventTarget,
  init: KeyboardEventInit,
  beforeHandler?: (e: KeyboardEvent) => void,
): ReturnType<typeof stepDirectionFromKey> {
  let result: ReturnType<typeof stepDirectionFromKey> | undefined;
  if (beforeHandler) target.addEventListener('keydown', beforeHandler as EventListener);
  const listener = (e: KeyboardEvent): void => {
    result = stepDirectionFromKey(e);
  };
  window.addEventListener('keydown', listener);
  target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
  window.removeEventListener('keydown', listener);
  if (result === undefined) throw new Error('keydown not received');
  return result;
}

function mount(html: string): HTMLElement {
  document.body.innerHTML = html;
  const el = document.querySelector<HTMLElement>('[data-target]');
  if (!el) throw new Error('no [data-target]');
  return el;
}

describe('stepDirectionFromKey', () => {
  it('maps ← to previous and → to next', () => {
    expect(press(document.body, { key: 'ArrowLeft' })).toBe('previous');
    expect(press(document.body, { key: 'ArrowRight' })).toBe('next');
  });

  it('ignores other keys', () => {
    expect(press(document.body, { key: 'ArrowUp' })).toBeNull();
  });

  it.each([
    ['input', '<input data-target />'],
    ['textarea', '<textarea data-target></textarea>'],
    ['select', '<select data-target><option>a</option></select>'],
    ['contenteditable', '<div contenteditable="true"><span data-target>x</span></div>'],
  ])('leaves arrows to a %s being edited', (_name, html) => {
    expect(press(mount(html), { key: 'ArrowRight' })).toBeNull();
  });

  it('still steps from an element explicitly not editable', () => {
    const el = mount('<div contenteditable="false"><span data-target>x</span></div>');
    expect(press(el, { key: 'ArrowRight' })).toBe('next');
  });

  it.each(['tab', 'slider', 'textbox', 'combobox', 'menuitem', 'option'])(
    'leaves arrows to a widget with role %s',
    (role) => {
      const el = mount(`<div role="${role}"><span data-target>x</span></div>`);
      expect(press(el, { key: 'ArrowLeft' })).toBeNull();
    },
  );

  it.each(['dialog', 'alertdialog', 'menu'])('does nothing while a %s is open', (role) => {
    const el = mount(`<div role="${role}"></div><button data-target>x</button>`);
    expect(press(el, { key: 'ArrowLeft' })).toBeNull();
  });

  it.each([{ ctrlKey: true }, { altKey: true }, { shiftKey: true }, { metaKey: true }])(
    'ignores arrows combined with a modifier (%o)',
    (modifier) => {
      expect(press(document.body, { key: 'ArrowRight', ...modifier })).toBeNull();
    },
  );

  it('ignores auto-repeat from a held key', () => {
    expect(press(document.body, { key: 'ArrowRight', repeat: true })).toBeNull();
  });

  it('ignores a key already handled by another component', () => {
    const el = mount('<button data-target>x</button>');
    expect(press(el, { key: 'ArrowRight' }, (e) => e.preventDefault())).toBeNull();
  });
});
