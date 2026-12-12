import { describe, expect, it } from 'vitest';
import type { TabRef } from './types';
import { controlledReducer, type ControlledState } from './controlled';

const mainA: TabRef = { windowLabel: 'main', tabId: 'a' };
const mainB: TabRef = { windowLabel: 'main', tabId: 'b' };
const detachedC: TabRef = { windowLabel: 'guide-c', tabId: 'c' };

function state(overrides: Partial<ControlledState>): ControlledState {
  return { controlled: null, tabs: [mainA, mainB, detachedC], mainActive: mainA, ...overrides };
}

describe('controlledReducer', () => {
  it('gives control to the guide the user interacts with, in any window', () => {
    const next = controlledReducer(state({ controlled: mainA }), {
      type: 'interact',
      tab: { ...detachedC },
    });
    expect(next.controlled).toEqual(detachedC);
  });

  it('gives control to the guide of a focused detached window', () => {
    const next = controlledReducer(state({ controlled: mainA }), {
      type: 'focusWindow',
      tab: detachedC,
    });
    expect(next.controlled).toEqual(detachedC);
  });

  it('keeps control unchanged when a window without a guide (Dofus) gets focus', () => {
    const next = controlledReducer(state({ controlled: detachedC }), {
      type: 'focusWindow',
      tab: null,
    });
    expect(next.controlled).toEqual(detachedC);
  });

  it('falls back to the main window active tab when the controlled guide closes', () => {
    const next = controlledReducer(state({ controlled: detachedC, mainActive: mainB }), {
      type: 'closed',
      tab: { ...detachedC },
    });
    expect(next.controlled).toEqual(mainB);
  });

  it('keeps control when another guide closes', () => {
    const next = controlledReducer(state({ controlled: detachedC }), {
      type: 'closed',
      tab: mainB,
    });
    expect(next.controlled).toEqual(detachedC);
  });

  it('never points at a closed tab, even when it was also the main active tab', () => {
    const next = controlledReducer(state({ controlled: mainA, mainActive: mainA }), {
      type: 'closed',
      tab: mainA,
    });
    expect(next.controlled).toBeNull();
  });

  it('controls nothing once the last guide is closed', () => {
    const next = controlledReducer(
      { controlled: mainA, tabs: [mainA], mainActive: mainA },
      {
        type: 'closed',
        tab: mainA,
      },
    );
    expect(next.controlled).toBeNull();
  });

  it('ignores interactions with a tab that is not open', () => {
    const next = controlledReducer(state({ controlled: mainA }), {
      type: 'interact',
      tab: { windowLabel: 'guide-z', tabId: 'z' },
    });
    expect(next.controlled).toEqual(mainA);
  });
});
