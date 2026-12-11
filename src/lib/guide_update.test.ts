import { describe, expect, it } from 'vitest';
import { diffSteps, remapProgress, updateNotice, type StepDiff } from './guide_update';
import type { GuideProgress, GuideStep } from './types';

const step = (id: number, over: Partial<GuideStep> = {}): GuideStep => ({
  id,
  name: null,
  map: null,
  x: null,
  y: null,
  html: `<p>${id}</p>`,
  ...over,
});

const steps = (...ids: number[]) => ids.map((id) => step(id));

const progress = (currentStep: number, checked: Record<number, number[]> = {}): GuideProgress => ({
  currentStep,
  checked,
  updatedAt: '2026-12-01T00:00:00.000Z',
});

describe('diffSteps', () => {
  it('counts added, removed and changed steps by id, whatever their position', () => {
    const before = [step(1), step(2), step(3), step(4)];
    const after = [step(4), step(1, { html: '<p>new</p>' }), step(3), step(5), step(6)];
    expect(diffSteps(before, after)).toEqual({ added: 2, removed: 1, changed: 1, rebuilt: false });
  });

  it.each<[string, Partial<GuideStep>]>([
    ['text', { html: '<p>other</p>' }],
    ['name', { name: 'Renamed' }],
    ['map', { map: 'Incarnam' }],
    ['x position', { x: 4 }],
    ['y position', { y: -2 }],
  ])('counts a step whose %s changed as changed', (_, over) => {
    expect(diffSteps([step(1)], [step(1, over)]).changed).toBe(1);
  });

  it('flags a guide whose old and new steps share no id as rebuilt', () => {
    expect(diffSteps(steps(1, 2), steps(3, 4)).rebuilt).toBe(true);
  });

  it('does not flag a guide that keeps at least one step as rebuilt', () => {
    expect(diffSteps(steps(1, 2), steps(2, 3)).rebuilt).toBe(false);
  });
});

describe('remapProgress', () => {
  it('keeps the current step on the same step id when steps are inserted before it', () => {
    expect(
      remapProgress(progress(1), steps(10, 20, 30), steps(5, 10, 15, 20, 30)).currentStep,
    ).toBe(3);
  });

  it('moves to the next surviving step when the current one was removed', () => {
    expect(remapProgress(progress(1), steps(10, 20, 30, 40), steps(10, 40)).currentStep).toBe(1);
  });

  it('falls back to the previous surviving step when no later step survives', () => {
    expect(remapProgress(progress(2), steps(10, 20, 30), steps(10, 99)).currentStep).toBe(0);
  });

  it('remaps a current step saved beyond the old guide from its last step', () => {
    expect(remapProgress(progress(9), steps(10, 20), steps(5, 10, 20)).currentStep).toBe(2);
  });

  it('moves checkboxes with their step and drops those of removed steps', () => {
    const remapped = remapProgress(
      progress(0, { 0: [1], 1: [0, 2], 2: [3] }),
      steps(10, 20, 30),
      steps(30, 5, 10),
    );
    expect(remapped.checked).toEqual({ 0: [3], 2: [1] });
  });

  it('keeps indexes, bounded to the new length, when the guide was rebuilt', () => {
    const remapped = remapProgress(
      progress(4, { 0: [1], 3: [0] }),
      steps(1, 2, 3, 4, 5),
      steps(7, 8),
    );
    expect(remapped.currentStep).toBe(1);
    expect(remapped.checked).toEqual({ 0: [1] });
  });

  it('does not modify the given progress', () => {
    const original = progress(1, { 1: [0] });
    const copy = structuredClone(original);
    remapProgress(original, steps(10, 20), steps(20));
    expect(original).toEqual(copy);
  });
});

describe('updateNotice', () => {
  const diff = (over: Partial<StepDiff>): StepDiff => ({
    added: 0,
    removed: 0,
    changed: 0,
    rebuilt: false,
    ...over,
  });

  it('warns that progress could not be remapped when a rebuilt guide had progress', () => {
    expect(updateNotice(diff({ added: 2, removed: 3, rebuilt: true }), true)).toBe('rebuilt');
  });

  it('does not warn about a rebuilt guide nobody had progress on', () => {
    expect(updateNotice(diff({ added: 2, removed: 3, rebuilt: true }), false)).toBe('details');
  });

  it('says progress was remapped when steps were added or removed under some progress', () => {
    expect(updateNotice(diff({ removed: 1 }), true)).toBe('remapped');
  });

  it('gives the plain notice when no step changed', () => {
    expect(updateNotice(diff({}), true)).toBe('plain');
  });
});
