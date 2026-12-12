import type { Pos } from './types';

export type PositionMatch = { start: number; end: number; pos: Pos };

const POSITION = /\[\s*(-?\d+)\s*,\s*(-?\d+)\s*\]/g;

/** Positions `[x,y]` du texte (espaces tolérés autour des nombres). `end` est exclusif. */
export function findPositions(text: string): PositionMatch[] {
  return [...text.matchAll(POSITION)].map((m) => ({
    start: m.index,
    end: m.index + m[0].length,
    pos: { x: Number(m[1]), y: Number(m[2]) },
  }));
}

export function travelCommand(p: Pos): string {
  return `/travel ${p.x} ${p.y}`;
}

/** Texte copié dans le presse-papiers : commande `/travel` ou position brute `[x,y]`. */
export function copyText(p: Pos, asTravel: boolean): string {
  return asTravel ? travelCommand(p) : `[${p.x},${p.y}]`;
}
