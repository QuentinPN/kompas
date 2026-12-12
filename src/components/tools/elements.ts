import type { Element } from '../../lib/tools/boss_calc';

/** Couleurs des éléments : fond de tuile et teinte vive (contour, texte). */
export const ELEMENT_COLORS: Record<Element, { bg: string; ring: string }> = {
  neutral: { bg: 'rgba(160,160,160,.2)', ring: '#c8c8c8' },
  earth: { bg: 'rgba(176,124,60,.25)', ring: '#d9a066' },
  fire: { bg: 'rgba(220,80,60,.25)', ring: '#ff7a5c' },
  water: { bg: 'rgba(60,140,230,.3)', ring: '#5ab0ff' },
  air: { bg: 'rgba(80,200,120,.25)', ring: '#6ee49a' },
};
