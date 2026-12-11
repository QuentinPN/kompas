import { parseGuideLink } from './guide_links';
import { findPositions } from './positions';
import type { Pos } from './types';

const CHECKBOX = 'input[type="checkbox"]';
const INLINE_ENTITY = '.pos-chip, a, .guide-step, [class*="tag-"]';

export type StepClick =
  | { kind: 'position'; pos: Pos }
  | { kind: 'external'; url: string }
  | { kind: 'guide'; guideId: number; step: number | null; stepId: number | null }
  | { kind: 'image'; src: string; alt: string };

/** Coche les cases de `root` dont l'index (ordre DOM) est dans `checked`, décoche les autres. */
export function syncCheckboxes(root: ParentNode, checked: readonly number[]): void {
  const wanted = new Set(checked);
  root.querySelectorAll<HTMLInputElement>(CHECKBOX).forEach((box, index) => {
    box.checked = wanted.has(index);
  });
}

export function checkboxIndex(root: ParentNode, box: Element): number {
  return [...root.querySelectorAll(CHECKBOX)].indexOf(box);
}

/** Remplace chaque position `[x,y]` du texte par une puce cliquable (hors liens et étiquettes). */
export function wrapPositions(root: HTMLElement): void {
  const doc = root.ownerDocument;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement?.closest(INLINE_ENTITY)) texts.push(node as Text);
  }
  for (const text of texts) {
    const matches = findPositions(text.data);
    if (matches.length === 0) continue;
    const fragment = doc.createDocumentFragment();
    let cursor = 0;
    for (const { start, end, pos } of matches) {
      if (start < cursor) continue;
      fragment.append(text.data.slice(cursor, start));
      const chip = doc.createElement('span');
      chip.className = 'pos-chip';
      chip.setAttribute('role', 'button');
      chip.tabIndex = 0;
      chip.dataset.x = String(pos.x);
      chip.dataset.y = String(pos.y);
      chip.textContent = text.data.slice(start, end);
      fragment.append(chip);
      cursor = end;
    }
    fragment.append(text.data.slice(cursor));
    text.replaceWith(fragment);
  }
}

function httpUrl(href: string | null): string | null {
  if (!href) return null;
  try {
    const url = new URL(href);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

/** Traduit un clic (ou une activation clavier) sur le contenu d'une étape en action. */
export function resolveStepClick(target: EventTarget | null): StepClick | null {
  if (!(target instanceof Element)) return null;
  const chip = target.closest<HTMLElement>('.pos-chip');
  if (chip) {
    const x = Number(chip.dataset.x);
    const y = Number(chip.dataset.y);
    return Number.isInteger(x) && Number.isInteger(y) ? { kind: 'position', pos: { x, y } } : null;
  }
  const anchor = target.closest('a');
  if (anchor) {
    const url = httpUrl(anchor.getAttribute('href'));
    return url ? { kind: 'external', url } : null;
  }
  const guide = target.closest('.guide-step');
  if (guide) {
    const link = parseGuideLink(guide);
    return link ? { kind: 'guide', ...link } : null;
  }
  if (target instanceof HTMLImageElement && !target.closest('[class*="tag-"]')) {
    return { kind: 'image', src: target.currentSrc || target.src, alt: target.alt };
  }
  return null;
}

/**
 * Ajoute en tête de chaque bloc de quête son titre (nom de la quête et, s'il est connu, son étape :
 * début / en cours / fin). Le texte vient des attributs `data-quest-*` posés par `sanitizeStepHtml`
 * et n'est inséré que comme texte.
 */
export function addQuestTitles(root: HTMLElement, statusLabel: (status: string) => string): void {
  const doc = root.ownerDocument;
  root.querySelectorAll<HTMLElement>('.quest-block[data-quest-name]').forEach((block) => {
    const title = doc.createElement('div');
    title.className = 'quest-title';
    const name = doc.createElement('span');
    name.textContent = block.dataset.questName ?? '';
    title.append(name);
    const status = block.dataset.questStatus;
    if (status) {
      const badge = doc.createElement('span');
      badge.className = `quest-status quest-status-${status}`;
      badge.textContent = statusLabel(status);
      title.append(badge);
    }
    block.prepend(title);
  });
}
