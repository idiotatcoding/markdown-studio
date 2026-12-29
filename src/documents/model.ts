import { sha256 } from '../storage/hash';
import type { DocumentSummary, MarkdownDocument } from '../types';

export const DEFAULT_THEME = 'things';
export const MAX_NAME = 200;

/** Los saltos de línea se guardan como los devuelve el editor. */
export const normalizeText = (text: string): string => text.replace(/\r\n?/g, '\n');

/** Sin caracteres de control ni espacios sobrantes. Vacío si no queda nada. */
export const cleanName = (name: string): string =>
  // eslint-disable-next-line no-control-regex
  name.replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim().slice(0, MAX_NAME).trim();

export const cleanFolder = (folder: string): string =>
  folder
    .split(/[\\/]/)
    .map(cleanName)
    .filter((part) => part && part !== '.' && part !== '..')
    .join('/');

/** Sin `#`, vacías ni repetidas, aunque cambien las mayúsculas. */
export function cleanTags(tags: string[]): string[] {
  const unique = new Map<string, string>();
  for (const tag of tags) {
    const clean = cleanName(tag.replace(/,/g, ' ').replace(/^[#\s]+/, ''));
    if (clean && !unique.has(clean.toLowerCase())) unique.set(clean.toLowerCase(), clean);
  }
  return [...unique.values()];
}

/** Añade ` (2)`, ` (3)`... si el nombre ya está en uso, sin distinguir mayúsculas. */
export function uniqueName(name: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((other) => other.toLowerCase()));
  let candidate = name;
  for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = `${name} (${n})`;
  return candidate;
}

/** Nombres que ya se usan en una carpeta, sin contar la papelera. */
export const namesIn = (docs: readonly DocumentSummary[], folder: string): string[] =>
  docs.filter((doc) => !doc.enPapelera && doc.carpeta === folder).map((doc) => doc.nombre);

export async function buildDocument(
  fields: Pick<MarkdownDocument, 'nombre' | 'contenido'> & Partial<MarkdownDocument>,
): Promise<MarkdownDocument> {
  const contenido = normalizeText(fields.contenido);
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    temaId: DEFAULT_THEME,
    carpeta: '',
    etiquetas: [],
    favorito: false,
    enPapelera: false,
    creado: now,
    modificado: now,
    ...fields,
    contenido,
    contentHash: await sha256(contenido),
  };
}

export function summarize(doc: MarkdownDocument): DocumentSummary {
  const summary: DocumentSummary & { contenido?: string } = { ...doc };
  delete summary.contenido;
  return summary;
}

const LARGE_REMOVAL = 1000;
const SMALL_DOCUMENT = 200;

/** ¿Se ha quitado o sustituido de golpe tanto texto que conviene conservar la versión anterior? */
export function isLargeChange(before: string, after: string): boolean {
  const limit = Math.min(before.length, after.length);
  let start = 0;
  while (start < limit && before.charCodeAt(start) === after.charCodeAt(start)) start++;
  let end = 0;
  while (
    end < limit - start &&
    before.charCodeAt(before.length - 1 - end) === after.charCodeAt(after.length - 1 - end)
  ) {
    end++;
  }
  const removed = before.length - start - end;
  return removed >= LARGE_REMOVAL || (removed >= SMALL_DOCUMENT && removed >= before.length / 2);
}
