import { parseGuideLink } from './guide_links';
import { findPositions } from './positions';
import type { Pos } from './types';

const CHECKBOX = 'input[type="checkbox"]';
const INLINE_ENTITY = '.pos-chip, a, .guide-step, [class*="tag-"]';
const INLINE_ICON_HOST = '[class*="tag-"], .guide-step';
const WIDTH_CLASSES = ['img-small', 'img-medium', 'img-large'];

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
  if (target instanceof HTMLImageElement && isContentImage(target)) {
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

/** Image de contenu (zoomable, remplaçable par un cadre) ; les petites icônes d'étiquette n'en sont pas. */
export function isContentImage(img: HTMLImageElement): boolean {
  return !img.closest(INLINE_ICON_HOST);
}

const SVG_NS = 'http://www.w3.org/2000/svg';
// Tracés de l'icône lucide « image-off ».
const IMAGE_OFF_PATHS = [
  'M2 2l20 20',
  'M10.41 10.41a2 2 0 1 1-2.83-2.83',
  'M13.5 13.5L6 21',
  'M18 12l3 3',
  'M3.59 3.59A2 2 0 0 0 3 5v14a2 2 0 0 0 2 2h14c.55 0 1.052-.22 1.41-.59',
  'M21 15V5a2 2 0 0 0-2-2H9',
];

function imageOffIcon(doc: Document): SVGElement {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of IMAGE_OFF_PATHS) {
    const path = doc.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

/**
 * Cadre qui remplace une image de contenu non chargée : icône, message, bouton « Réessayer » (remet
 * l'image à la place du cadre et recharge son `src`) et lien « Ouvrir dans le navigateur » (si l'URL
 * est http(s)) que `resolveStepClick` traite comme tout lien externe. Garde la classe de largeur.
 */
export function brokenImageFrame(img: HTMLImageElement, t: (key: string) => string): HTMLElement {
  const doc = img.ownerDocument;
  const src = img.getAttribute('src') ?? '';
  const frame = doc.createElement('div');
  frame.className = [
    'broken-image',
    ...WIDTH_CLASSES.filter((c) => img.classList.contains(c)),
  ].join(' ');
  frame.setAttribute('role', 'group');

  const message = doc.createElement('span');
  message.className = 'broken-image-message';
  message.append(imageOffIcon(doc), t('step.image.unavailable'));
  frame.append(message);

  const actions = doc.createElement('span');
  actions.className = 'broken-image-actions';
  const retry = doc.createElement('button');
  retry.type = 'button';
  retry.textContent = t('step.image.retry');
  retry.addEventListener('click', () => {
    frame.replaceWith(img);
    img.src = src;
  });
  actions.append(retry);
  const url = httpUrl(src);
  if (url) {
    const open = doc.createElement('a');
    open.href = url;
    open.textContent = t('step.image.open');
    actions.append(open);
  }
  frame.append(actions);
  return frame;
}

/** Image en erreur : cadre de secours si c'est une image de contenu, sinon (icône d'étiquette) masquée. */
export function handleImageError(img: HTMLImageElement, t: (key: string) => string): void {
  if (isContentImage(img)) img.replaceWith(brokenImageFrame(img, t));
  else img.style.display = 'none';
}
