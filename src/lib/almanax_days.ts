import { toParisDate } from './api';

const DAY_MS = 24 * 60 * 60 * 1000;

function parseIso(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number);
  return Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1);
}

/**
 * Les `count` jours de Paris (`YYYY-MM-DD`) qui suivent le jour de `now`.
 * Le calcul se fait sur le calendrier (UTC), jamais en ajoutant 24 h : un jour de changement
 * d'heure dure 23 h ou 25 h et ferait répéter ou sauter une date.
 */
export function nextParisDates(now: Date, count: number): string[] {
  const start = parseIso(toParisDate(now));
  return Array.from({ length: count }, (_, i) =>
    new Date(start + (i + 1) * DAY_MS).toISOString().slice(0, 10),
  );
}

/** Un instant qui tombe, à Paris, le jour `iso` (midi UTC = 13 h ou 14 h à Paris), pour `fetchAlmanax`. */
export function parisDateToInstant(iso: string): Date {
  return new Date(parseIso(iso) + DAY_MS / 2);
}
