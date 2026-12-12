import { describe, expect, it } from 'vitest';
import {
  GUIDE_LINK_LEGACY_HTML,
  GUIDE_LINK_OTHER_HTML,
  GUIDE_LINK_SELF_HTML,
} from './__fixtures__/step_samples';
import { linkLandingIndex, linkStepIndex, parseGuideLink } from './guide_links';
import { sanitizeStepHtml } from './sanitize';

function linkOf(html: string): Element {
  const root = document.createElement('div');
  root.innerHTML = sanitizeStepHtml(html);
  const el = root.querySelector('.guide-step');
  if (!el) throw new Error('lien de guide absent après assainissement');
  return el;
}

describe('parseGuideLink', () => {
  it.each([
    ['guide externe, étape 78', GUIDE_LINK_OTHER_HTML, { guideId: 2, stepId: 87, step: 78 }],
    ['guide courant (guideid 0)', GUIDE_LINK_SELF_HTML, { guideId: 0, stepId: 9001, step: 1 }],
    [
      'lien historique (stepid 0)',
      GUIDE_LINK_LEGACY_HTML,
      { guideId: 1074, stepId: null, step: 1 },
    ],
  ])('lit les identifiants du balisage serveur : %s', (_name, html, expected) => {
    expect(parseGuideLink(linkOf(html))).toEqual(expected);
  });

  it("ignore un guideid non numérique et un numéro d'étape invalide", () => {
    const bad = '<span class="guide-step" guideid="12abc" stepnumber="1">x</span>';
    expect(parseGuideLink(linkOf(bad))).toBeNull();
    const noStep = '<span class="guide-step" guideid="7" stepnumber="0">x</span>';
    expect(parseGuideLink(linkOf(noStep))).toEqual({ guideId: 7, stepId: null, step: null });
  });
});

describe('linkStepIndex', () => {
  const steps = [{ id: 10 }, { id: 20 }, { id: 30 }];

  it.each([
    ['stepId found: it wins over a stale step number', { stepId: 30, step: 1 }, 2],
    ['stepId unknown: falls back to the 1-based step number', { stepId: 99, step: 2 }, 1],
    ['no stepId: 1-based step number', { stepId: null, step: 1 }, 0],
    ['step number past the end: last step', { stepId: null, step: 8 }, 2],
    ['nothing usable', { stepId: null, step: null }, null],
  ])('%s', (_name, target, expected) => {
    expect(linkStepIndex(steps, target)).toBe(expected);
  });

  it('has no target step in a guide without steps', () => {
    expect(linkStepIndex([], { stepId: null, step: 1 })).toBeNull();
  });
});

describe('linkLandingIndex', () => {
  const steps = [{ id: 10 }, { id: 20 }, { id: 30 }];

  it.each([
    ['saved step ahead of the link: stays', { stepId: 10, step: 1 }, 2, 2],
    ['link ahead of the saved step: moves forward', { stepId: 30, step: 3 }, 1, 2],
    ['no progress: the linked step wins', { stepId: 20, step: 2 }, 0, 1],
    ['stepId wins over a stale step number', { stepId: 30, step: 1 }, 1, 2],
  ])('%s', (_name, target, current, expected) => {
    expect(linkLandingIndex(steps, target, current)).toBe(expected);
  });

  it('has no landing step when the link designates none', () => {
    expect(linkLandingIndex(steps, { stepId: null, step: null }, 1)).toBeNull();
  });
});
