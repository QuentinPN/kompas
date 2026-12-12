import DOMPurify from 'dompurify';
import type { Config } from 'dompurify';

// Le HTML des étapes vient d'un serveur tiers : il ne doit atteindre le DOM qu'après ce passage.
// Instance dédiée pour que nos hooks ne fuient pas vers d'autres usages de DOMPurify.
const purify = DOMPurify(window);

const ALLOWED_TAGS = [
  'p',
  'span',
  'strong',
  'em',
  'b',
  'i',
  'u',
  'br',
  'ul',
  'ol',
  'li',
  'label',
  'input',
  'img',
  'a',
  'div',
];

// Les liens de guide sont des <span class="guide-step" guideid stepid stepnumber> et les blocs de
// quête des <div class="quest-block" questname status> : le hook `beforeSanitizeAttributes` recopie
// ces attributs non standard vers les data-* ci-dessous.
const ALLOWED_ATTR = [
  'href',
  'src',
  'alt',
  'class',
  'style',
  'type',
  'data-guide-id',
  'data-step-number',
  'data-step-id',
  'data-quest-name',
  'data-quest-status',
];

const CONFIG: Config = {
  ALLOWED_TAGS,
  ALLOWED_ATTR,
  ALLOW_DATA_ATTR: false,
  ALLOWED_URI_REGEXP: /^https?:\/\//i,
  // Sans cela, DOMPurify teste la valeur de tout attribut hors liste « sûre » contre l'expression ci-dessus.
  ADD_URI_SAFE_ATTR: [
    'type',
    'data-guide-id',
    'data-step-number',
    'data-step-id',
    'data-quest-name',
    'data-quest-status',
  ],
};

// Classes du serveur seulement : toute autre classe pourrait emprunter les utilitaires de l'application.
const ALLOWED_CLASSES = new Set([
  'tag-item',
  'tag-monster',
  'tag-dungeon',
  'tag-quest',
  'quest-block',
  'guide-step',
  'img-small',
  'img-medium',
  'img-large',
]);

const COLOR = /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([\d\s,.%/-]+\)|[a-z]{3,20})$/i;
const TEXT_ALIGN = /^(left|right|center|justify)$/i;
const STYLE_RULES: Record<string, RegExp> = {
  color: COLOR,
  'background-color': COLOR,
  'text-align': TEXT_ALIGN,
};

function cleanStyle(style: string): string {
  const kept: string[] = [];
  for (const declaration of style.split(';')) {
    const colon = declaration.indexOf(':');
    if (colon < 0) continue;
    const property = declaration.slice(0, colon).trim().toLowerCase();
    const value = declaration.slice(colon + 1).trim();
    if (STYLE_RULES[property]?.test(value)) kept.push(`${property}: ${value}`);
  }
  return kept.join('; ');
}

const isCheckboxType = (type: string | null | undefined) => type?.toLowerCase() === 'checkbox';

const HTTP_URL = /^https?:\/\//i;
const QUEST_STATUSES = new Set(['start', 'in_progress', 'end']);
const MAX_QUEST_NAME = 200;
const INTEGER = /^\d{1,12}$/;

purify.addHook('uponSanitizeElement', (node) => {
  // Un champ qui n'est pas une case à cocher est retiré : il décalerait l'indexation des cases.
  if (node instanceof HTMLInputElement && !isCheckboxType(node.getAttribute('type'))) node.remove();
});

purify.addHook('beforeSanitizeAttributes', (node) => {
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  node.removeAttribute('data-guide-id');
  node.removeAttribute('data-step-number');
  node.removeAttribute('data-step-id');
  node.removeAttribute('data-quest-name');
  node.removeAttribute('data-quest-status');
  if (node.classList.contains('quest-block')) {
    // Titre du bloc (`questname`, à défaut `title`) et étape de la quête : affichés en en-tête.
    const name = (node.getAttribute('questname') || node.getAttribute('title') || '').trim();
    const status = node.getAttribute('status');
    if (name) node.setAttribute('data-quest-name', name.slice(0, MAX_QUEST_NAME));
    if (status !== null && QUEST_STATUSES.has(status))
      node.setAttribute('data-quest-status', status);
  }
  if (!node.classList.contains('guide-step')) return;
  const guideId = node.getAttribute('guideid');
  const step = node.getAttribute('stepnumber');
  const stepId = node.getAttribute('stepid');
  if (guideId !== null && INTEGER.test(guideId)) node.setAttribute('data-guide-id', guideId);
  if (step !== null && INTEGER.test(step)) node.setAttribute('data-step-number', step);
  if (stepId !== null && INTEGER.test(stepId)) node.setAttribute('data-step-id', stepId);
});

purify.addHook('uponSanitizeAttribute', (node, event) => {
  switch (event.attrName) {
    case 'style': {
      const style = cleanStyle(event.attrValue);
      event.attrValue = style;
      event.keepAttr = style !== '';
      break;
    }
    case 'class': {
      const classes = event.attrValue.split(/\s+/).filter((c) => ALLOWED_CLASSES.has(c));
      event.attrValue = classes.join(' ');
      event.keepAttr = classes.length > 0;
      break;
    }
    case 'src':
      // DOMPurify autorise `data:` sur <img> : on n'accepte que http(s).
      event.keepAttr = HTTP_URL.test(event.attrValue);
      break;
    case 'type':
      // DOMPurify a déjà retiré l'attribut du nœud : on juge la valeur fournie par l'événement.
      event.keepAttr = node.nodeName === 'INPUT' && isCheckboxType(event.attrValue);
      break;
  }
});

export function sanitizeStepHtml(html: string): string {
  return purify.sanitize(html, CONFIG);
}
