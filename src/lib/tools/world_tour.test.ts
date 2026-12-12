import { describe, expect, it } from 'vitest';
import type { Guide, GuideProgress } from '../types';
import {
  indexGuide,
  itemStatus,
  toggledOverride,
  type IndexedGuide,
  type TourItem,
} from './world_tour';

// Markup of a Ganymède step: `data-id` is the game id, `id` an unrelated number.
const dungeonTag = (id: number) =>
  `<span data-type="custom-tag" class="tag-dungeon" id="999" data-id="${id}"><span>Donjon</span></span>`;
const monsterTag = (id: number) =>
  `<span class="tag-monster" data-id="${id}" id="998" type="monster"><span>Boss</span></span>`;
const task = (content: string) =>
  `<li data-checked="false" data-type="taskItem"><label><input type="checkbox"><span></span></label><div><p>${content}</p></div></li>`;

function guide(id: number, steps: string[]): Guide {
  return {
    id,
    name: `Guide ${id}`,
    status: 'gp',
    lang: 'fr',
    gameType: 'dofus',
    descriptionHtml: '',
    nodeImage: null,
    likes: 0,
    dislikes: 0,
    updatedAt: '2026-01-01T00:00:00Z',
    author: null,
    steps: steps.map((html, i) => ({ id: 100 + i, name: null, map: null, x: null, y: null, html })),
  };
}

const item: TourItem = {
  key: '8',
  name: 'Grange du Tournesol Affamé',
  dungeon: null,
  dungeonId: 8,
  monsterIds: [799],
  minLevel: 20,
  stone: null,
  pos: null,
};

const indexed = (g: Guide, progress?: GuideProgress): IndexedGuide => ({
  id: g.id,
  name: g.name,
  index: indexGuide(g),
  progress,
});
const at = (currentStep: number, checked: Record<number, number[]> = {}): GuideProgress => ({
  currentStep,
  checked,
  updatedAt: '',
});

describe('indexGuide', () => {
  it('reads game ids from data-id and keeps dungeons and monsters apart', () => {
    const index = indexGuide(
      guide(1, ['<p>rien</p>', `<p>${dungeonTag(8)} puis ${monsterTag(147)}</p>`]),
    );
    expect(index.get('d:8')).toEqual([{ step: 1, stepId: 101, checkbox: null }]);
    expect(index.get('m:147')).toEqual([{ step: 1, stepId: 101, checkbox: null }]);
    expect(index.get('m:8')).toBeUndefined();
    expect(index.has('d:999')).toBe(false);
  });

  it('maps a tag to the checkbox of its task item, counted in document order', () => {
    const html = `<ul data-type="taskList">${task('Parler au PNJ')}${task(monsterTag(799))}</ul><p>${dungeonTag(8)}</p>`;
    const index = indexGuide(guide(1, [html]));
    expect(index.get('m:799')?.[0]?.checkbox).toBe(1);
    expect(index.get('d:8')?.[0]?.checkbox).toBeNull();
  });
});

describe('itemStatus', () => {
  const g = guide(5, ['<p>départ</p>', `<ul data-type="taskList">${task(monsterTag(799))}</ul>`]);

  it('is done once a step citing it is behind the current step', () => {
    const status = itemStatus(item, [indexed(g, at(2))], undefined, true);
    expect(status.done).toBe(true);
    expect(status.auto).toMatchObject({ guideId: 5, step: 1 });
  });

  it('is done when the checkbox holding the citation is checked on the current step', () => {
    expect(itemStatus(item, [indexed(g, at(1, { 1: [0] }))], undefined, true).done).toBe(true);
    const pending = itemStatus(item, [indexed(g, at(1))], undefined, true);
    expect(pending.done).toBe(false);
    expect(pending.next).toMatchObject({ guideId: 5, step: 1, stepId: 101 });
  });

  it('points to a downloaded guide the profile does not follow, never marking it done', () => {
    const status = itemStatus(item, [indexed(g)], undefined, true);
    expect(status.done).toBe(false);
    expect(status.next).toMatchObject({ guideId: 5, step: 1 });
  });

  it('never ticks a capture list from guide progress, pointing past the passed steps instead', () => {
    const twice = guide(6, [`<p>${dungeonTag(8)}</p>`, '<p>…</p>', `<p>${dungeonTag(8)}</p>`]);
    const status = itemStatus(item, [indexed(twice, at(1))], undefined, false);
    expect(status.done).toBe(false);
    expect(status.auto).toBeNull();
    expect(status.next).toMatchObject({ guideId: 6, step: 2 });
  });

  it('lets a manual value win over the guides', () => {
    const status = itemStatus(item, [indexed(g, at(2))], false, true);
    expect(status.done).toBe(false);
    expect(status.auto).not.toBeNull();
  });
});

it('clicking a row flips what it shows, and hands it back to the guides when they agree', () => {
  const g = guide(5, [`<p>${dungeonTag(8)}</p>`, '<p>fin</p>']);
  const autoDone = itemStatus(item, [indexed(g, at(1))], undefined, true);
  expect(toggledOverride(autoDone)).toBe(false);
  const unchecked = itemStatus(item, [indexed(g, at(1))], false, true);
  expect(toggledOverride(unchecked)).toBeNull();
  const notCited = itemStatus(item, [], undefined, true);
  expect(toggledOverride(notCited)).toBe(true);
});
