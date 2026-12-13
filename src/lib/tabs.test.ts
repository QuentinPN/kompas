import { describe, expect, it } from 'vitest';
import {
  attachTab,
  closeOtherTabs,
  closeTab,
  detachOrigin,
  detachTab,
  duplicateTab,
  EMPTY_TABS,
  ghostHash,
  moveTab,
  normalizeTabs,
  openTab,
  parseDetachedHash,
  parseGhostHash,
  type TabsState,
} from './tabs';

const main = (tabId: string) => ({ windowLabel: 'main', tabId });
const detached = (tabId: string) => ({ windowLabel: `guide-${tabId}`, tabId });

/** Trois onglets dans la fenêtre principale (a, b, c), `b` actif et contrôlé. */
function threeTabs(overrides: Partial<TabsState> = {}): TabsState {
  return {
    tabs: [
      { id: 'a', guideId: 1 },
      { id: 'b', guideId: 2 },
      { id: 'c', guideId: 3 },
    ],
    activeId: 'b',
    detached: [],
    controlled: main('b'),
    ...overrides,
  };
}

const ids = (s: TabsState) => s.tabs.map((t) => t.id);

describe('openTab', () => {
  it('adds a tab for a new guide, makes it active and controlled', () => {
    const { state, tabId } = openTab(threeTabs(), 9, 'n');
    expect(tabId).toBe('n');
    expect(ids(state)).toEqual(['a', 'b', 'c', 'n']);
    expect(state.activeId).toBe('n');
    expect(state.controlled).toEqual(main('n'));
  });

  it('focuses the existing tab instead of opening the same guide twice', () => {
    const { state, tabId } = openTab(threeTabs(), 3, 'n');
    expect(tabId).toBe('c');
    expect(ids(state)).toEqual(['a', 'b', 'c']);
    expect(state.activeId).toBe('c');
  });

  it('returns the detached tab of a guide already open in its own window', () => {
    const s = threeTabs({ detached: [{ id: 'd', guideId: 7 }] });
    const { state, tabId } = openTab(s, 7, 'n');
    expect(tabId).toBe('d');
    expect(ids(state)).toEqual(['a', 'b', 'c']);
    expect(state.controlled).toEqual(detached('d'));
  });

  it('records the link target on the opened tab', () => {
    const target = { stepId: 42, step: 3 };
    const { state } = openTab(threeTabs(), 3, 'n', target);
    expect(state.tabs.find((t) => t.id === 'c')?.target).toEqual(target);
  });
});

describe('closeTab', () => {
  it('activates the right-hand neighbour when the active tab closes', () => {
    const s = closeTab(threeTabs(), 'b');
    expect(ids(s)).toEqual(['a', 'c']);
    expect(s.activeId).toBe('c');
  });

  it('activates the left-hand neighbour when the last tab of the strip closes', () => {
    const s = closeTab(threeTabs({ activeId: 'c', controlled: main('c') }), 'c');
    expect(s.activeId).toBe('b');
  });

  it('hands control to the new active tab when the controlled tab closes', () => {
    const s = closeTab(threeTabs(), 'b');
    expect(s.controlled).toEqual(main('c'));
  });

  it('keeps the main active tab when a detached guide closes', () => {
    const s = closeTab(
      threeTabs({ detached: [{ id: 'd', guideId: 7 }], controlled: detached('d') }),
      'd',
    );
    expect(s.detached).toEqual([]);
    expect(s.activeId).toBe('b');
    expect(s.controlled).toEqual(main('b'));
  });

  it('leaves nothing controlled once the last guide is closed', () => {
    const s = closeTab({ ...EMPTY_TABS, tabs: [{ id: 'a', guideId: 1 }], activeId: 'a' }, 'a');
    expect(s).toEqual(EMPTY_TABS);
  });
});

describe('closeOtherTabs', () => {
  it('keeps only the given tab in the main window, active, and leaves detached windows open', () => {
    const s = closeOtherTabs(threeTabs({ detached: [{ id: 'd', guideId: 7 }] }), 'c');
    expect(ids(s)).toEqual(['c']);
    expect(s.activeId).toBe('c');
    expect(s.detached.map((t) => t.id)).toEqual(['d']);
  });
});

describe('moveTab', () => {
  it.each([
    [0, 2, ['b', 'c', 'a']],
    [2, 0, ['c', 'a', 'b']],
    [1, 9, ['a', 'c', 'b']],
  ])('moves the tab at %i to %i', (from, to, expected) => {
    expect(ids(moveTab(threeTabs(), from, to))).toEqual(expected);
  });
});

describe('duplicateTab', () => {
  it('opens a second tab of the same guide right after the source and activates it', () => {
    const s = duplicateTab(threeTabs(), 'a', 'n');
    expect(s.tabs.map((t) => [t.id, t.guideId])).toEqual([
      ['a', 1],
      ['n', 1],
      ['b', 2],
      ['c', 3],
    ]);
    expect(s.activeId).toBe('n');
  });
});

describe('detachTab / attachTab', () => {
  it('moves the tab into its own window, which takes control', () => {
    const s = detachTab(threeTabs(), 'b');
    expect(ids(s)).toEqual(['a', 'c']);
    expect(s.activeId).toBe('c');
    expect(s.detached).toEqual([{ id: 'b', guideId: 2 }]);
    expect(s.controlled).toEqual(detached('b'));
  });

  it('puts a detached tab back at the end of the strip, active and controlled', () => {
    const s = attachTab(detachTab(threeTabs(), 'a'), 'a');
    expect(ids(s)).toEqual(['b', 'c', 'a']);
    expect(s.detached).toEqual([]);
    expect(s.activeId).toBe('a');
    expect(s.controlled).toEqual(main('a'));
  });
});

describe('normalizeTabs', () => {
  it('starts empty from a missing or corrupted value', () => {
    expect(normalizeTabs(undefined)).toEqual(EMPTY_TABS);
    expect(normalizeTabs({ tabs: 'x', detached: [{ id: 5 }] })).toEqual(EMPTY_TABS);
  });

  it('drops malformed and duplicated tabs and repairs a dangling active/controlled tab', () => {
    const s = normalizeTabs({
      tabs: [{ id: 'a', guideId: 1 }, { id: 'a', guideId: 2 }, { id: 'bad id!', guideId: 3 }, {}],
      activeId: 'zz',
      detached: [{ id: 'd', guideId: 4 }],
      controlled: main('zz'),
    });
    expect(s.tabs).toEqual([{ id: 'a', guideId: 1 }]);
    expect(s.detached).toEqual([{ id: 'd', guideId: 4 }]);
    expect(s.activeId).toBe('a');
    expect(s.controlled).toEqual(main('a'));
  });

  it('restores detached windows and a detached controlled guide', () => {
    const saved = detachTab(threeTabs(), 'b');
    expect(normalizeTabs(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  });
});

describe('parseDetachedHash', () => {
  it.each([
    ['#detached=ab12', 'ab12'],
    ['', null],
    ['#detached=', null],
    ['#detached=../x', null],
  ])('%s → %s', (hash, expected) => {
    expect(parseDetachedHash(hash)).toBe(expected);
  });
});

describe('parseGhostHash', () => {
  it.each(['Pandala & Frigost #2', 'a+b=c%20d', 'Éclat de l’île', ''])(
    'restitue le titre %j tel quel',
    (title) => {
      expect(parseGhostHash(ghostHash(title))).toBe(title);
    },
  );

  it.each(['', '#detached=ab12'])('%j n’est pas un fantôme', (hash) => {
    expect(parseGhostHash(hash)).toBeNull();
  });
});

describe('detachOrigin', () => {
  it('place le coin de la fenêtre de façon que le curseur tienne la barre de titre', () => {
    expect(detachOrigin(500, 300)).toEqual({ x: 440, y: 286 });
  });

  it('arrondit les coordonnées fractionnaires de l’écran', () => {
    expect(detachOrigin(500.6, 300.4)).toEqual({ x: 441, y: 286 });
  });
});
