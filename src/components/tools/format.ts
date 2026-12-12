const numbers = new Intl.NumberFormat('fr-FR');

/** Nombre au format français, « — » s'il est inconnu. */
export const dash = (value: number | null): string =>
  value === null ? '—' : numbers.format(value);
