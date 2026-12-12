// Index d'une archive tar (ustar) non compressée, comme `images.tar` (writeTar de
// scripts/data/tar.ts) : position et taille de chaque fichier ordinaire, sans copier les données.

const BLOCK = 512;

export type TarEntry = { offset: number; size: number };

const decoder = new TextDecoder();

function field(bytes: Uint8Array, start: number, length: number): string {
  const slice = bytes.subarray(start, start + length);
  const end = slice.indexOf(0);
  return decoder.decode(end === -1 ? slice : slice.subarray(0, end));
}

/** Fichiers ordinaires de l'archive, par chemin (préfixe ustar compris). */
export function parseTarIndex(tar: Uint8Array): Map<string, TarEntry> {
  const index = new Map<string, TarEntry>();
  for (let offset = 0; offset + BLOCK <= tar.length;) {
    const header = tar.subarray(offset, offset + BLOCK);
    if (header.every((b) => b === 0)) break;
    const size = parseInt(field(header, 124, 12).trim() || '0', 8);
    if (!Number.isFinite(size) || size < 0) throw new Error('Invalid tar header');
    const type = header[156] ?? 0;
    const name = field(header, 0, 100);
    const prefix = field(header, 345, 155);
    const data = offset + BLOCK;
    if (data + size > tar.length) throw new Error('Truncated tar');
    // '0' ou NUL : fichier ordinaire.
    if (type === 0x30 || type === 0) {
      index.set(prefix ? `${prefix}/${name}` : name, { offset: data, size });
    }
    offset = data + Math.ceil(size / BLOCK) * BLOCK;
  }
  return index;
}
