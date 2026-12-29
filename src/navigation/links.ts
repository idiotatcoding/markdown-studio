import { addWithUniqueNames, attempt } from '../documents/actions';
import { library } from '../documents/library';
import { buildDocument, cleanFolder } from '../documents/model';
import { openDocument, session } from '../documents/session';
import { focusEditor } from '../editor/activeEditor';
import { openDialog } from '../state/dialog';
import type { DocumentSummary } from '../types';

type Target = Pick<DocumentSummary, 'id' | 'nombre' | 'carpeta' | 'enPapelera'>;

export const pathOf = ({ carpeta, nombre }: Target) => (carpeta ? `${carpeta}/${nombre}` : nombre);
export const keyOf = (text: string) => cleanFolder(text).normalize('NFC').toLowerCase();
/** Igual en todos los dispositivos, aunque haya nombres repetidos. */
const inOrder = (a: Target, b: Target) =>
  a.carpeta.localeCompare(b.carpeta) || (a.id < b.id ? -1 : 1);

export type Resolver<T extends Target> = (target: string, folder: string) => T | null;

/**
 * Busca a qué documento lleva un enlace: primero por la ruta escrita y después por el nombre, con
 * preferencia por la carpeta del documento que enlaza. No distingue mayúsculas.
 */
export function createResolver<T extends Target>(docs: readonly T[]): Resolver<T> {
  const paths = new Map<string, T>();
  const names = new Map<string, T[]>();
  for (const doc of docs.filter(({ enPapelera }) => !enPapelera).sort(inOrder)) {
    const path = keyOf(pathOf(doc));
    if (!paths.has(path)) paths.set(path, doc);
    const name = keyOf(doc.nombre);
    names.set(name, [...(names.get(name) ?? []), doc]);
  }
  return (target, folder) => {
    const key = keyOf(target);
    const byPath = key.includes('/') ? paths.get(key) : undefined;
    const named = names.get(key) ?? [];
    return byPath ?? named.find(({ carpeta }) => carpeta === folder) ?? named[0] ?? null;
  };
}

/** Lo que hay que escribir para enlazar un documento, o null si su nombre no se puede enlazar. */
export function linkTo<T extends Target>(doc: T, resolve: Resolver<T>, folder: string): string | null {
  const text = resolve(doc.nombre, folder)?.id === doc.id ? doc.nombre : pathOf(doc);
  return /[[\]|]/.test(text) ? null : text;
}

/** Abre el documento enlazado o, si no existe, propone crearlo. */
export async function followLink(target: string): Promise<void> {
  const { doc: current } = session.get();
  if (!current) return; // Sin almacenamiento no hay otros documentos.
  const doc = createResolver(library.get().docs)(target, current.carpeta);
  if (!doc) openDialog({ name: 'createLinked', target });
  else if (doc.id !== current.id && (await openDocument(doc.id))) focusEditor();
}

/** Sin carpeta escrita, el documento nuevo va junto al que lo enlaza. */
export async function createLinked(target: string): Promise<void> {
  await attempt(async () => {
    const parts = cleanFolder(target).split('/');
    const nombre = parts.pop() ?? '';
    const carpeta = parts.join('/') || (session.get().doc?.carpeta ?? '');
    const [doc] = await addWithUniqueNames([await buildDocument({ nombre, contenido: '', carpeta })]);
    if (doc && (await openDocument(doc.id))) focusEditor();
  });
}
