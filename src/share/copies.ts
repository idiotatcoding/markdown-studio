import { sha256 } from '../storage/hash';
import type { DocumentId } from '../types';
import type { SharedDocument } from './link';

const KEY = 'markdown-studio:copies';
const MAX_COPIES = 100;

type Copies = [key: string, id: DocumentId][];

/** Un enlace no lleva identificador: dos iguales llevan el mismo documento. */
const keyOf = ({ nombre, contenido, temaId }: SharedDocument) =>
  sha256(JSON.stringify([nombre, contenido, temaId]));

function read(): Copies {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? (saved as Copies) : [];
  } catch {
    return [];
  }
}

/** La copia que ya se guardó de este mismo documento, aunque después se haya escrito en ella. */
export async function findCopy(shared: SharedDocument): Promise<DocumentId | undefined> {
  const key = await keyOf(shared);
  return read().find((copy) => Array.isArray(copy) && copy[0] === key)?.[1];
}

export async function rememberCopy(shared: SharedDocument, id: DocumentId): Promise<void> {
  const key = await keyOf(shared);
  const others = read().filter((copy) => Array.isArray(copy) && copy[0] !== key);
  try {
    localStorage.setItem(KEY, JSON.stringify([[key, id], ...others].slice(0, MAX_COPIES)));
  } catch {
    // Sin ello, al abrir otra vez el enlace se ofrece guardar otra copia.
  }
}
