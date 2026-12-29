import { focusEditor } from '../editor/activeEditor';
import type { TemplateId } from '../editor/templates';
import { dictionaries } from '../i18n';
import { notify } from '../state/notice';
import { getPreferences } from '../state/preferences';
import { isQuotaError } from '../storage/database';
import type { DocumentId, MarkdownDocument, SnapshotReason } from '../types';
import { announceDocuments } from './changes';
import { clearFilters } from './filters';
import { library } from './library';
import { buildDocument, cleanFolder, cleanName, cleanTags, namesIn, uniqueName } from './model';
import {
  addDocuments,
  type ContentChange,
  createSnapshot,
  getDocument,
  patchDocument,
  purgeDocuments,
  replaceContents,
} from './repository';
import {
  flush,
  openDocument,
  openLatest,
  reportWriteError,
  session,
} from './session';

const t = () => dictionaries[getPreferences().locale];

/** Ejecuta un cambio y explica el fallo. Devuelve null si no se ha hecho. */
export async function attempt<T>(work: () => Promise<T>): Promise<T | null> {
  try {
    return await work();
  } catch (error) {
    if (isQuotaError(error)) reportWriteError(error);
    notify(isQuotaError(error) ? t().quotaExceeded : t().actionFailed);
    return null;
  }
}

const isOpen = (id: DocumentId) => session.get().doc?.id === id;

/** Añade documentos con nombres que no se repitan dentro de su carpeta. */
export async function addWithUniqueNames(docs: MarkdownDocument[]): Promise<MarkdownDocument[]> {
  const known = [...library.get().docs];
  const named = docs.map((doc) => {
    const next = { ...doc, nombre: uniqueName(doc.nombre, namesIn(known, doc.carpeta)) };
    known.push(next);
    return next;
  });
  await addDocuments(named);
  await announceDocuments(named.map(({ id }) => id));
  return named;
}

export type NewDocumentKind = 'blank' | TemplateId;

export async function createDocument(kind: NewDocumentKind, carpeta: string): Promise<void> {
  await attempt(async () => {
    let contenido = '';
    if (kind !== 'blank') {
      const { templateText } = await import('../editor/templates');
      contenido = templateText(kind, getPreferences().locale);
    }
    const nombre = kind === 'blank' ? t().untitled : t().templates[kind];
    const [doc] = await addWithUniqueNames([await buildDocument({ nombre, contenido, carpeta })]);
    if (!doc) return;
    clearFilters(carpeta);
    if (await openDocument(doc.id)) focusEditor();
  });
}

export async function duplicateDocument(id: DocumentId): Promise<void> {
  await attempt(async () => {
    if (isOpen(id)) await flush();
    const source = await getDocument(id);
    if (!source) return;
    const { nombre, contenido, temaId, carpeta, etiquetas } = source;
    const copy = await buildDocument({
      nombre: t().copyOf(nombre),
      contenido,
      temaId,
      carpeta,
      etiquetas,
    });
    const [doc] = await addWithUniqueNames([copy]);
    if (doc) await openDocument(doc.id);
  });
}

type Change = Parameters<typeof patchDocument>[1];

async function patch(id: DocumentId, change: Change): Promise<boolean> {
  const done = await attempt(async () => {
    const found = await patchDocument(id, change);
    await announceDocuments([id]);
    return found;
  });
  return done ?? false;
}

/** Como `patch`, pero sin repetir un nombre en la carpeta: un enlace `[[...]]` solo llegaría a uno. */
async function place(id: DocumentId, change: Change): Promise<void> {
  const { docs } = library.get();
  const doc = docs.find((other) => other.id === id);
  if (!doc) {
    await patch(id, change);
    return;
  }
  const { nombre, carpeta } = { ...doc, ...change };
  const others = docs.filter((other) => other.id !== id);
  const name = uniqueName(nombre, namesIn(others, carpeta));
  const saved = await patch(id, name === doc.nombre ? change : { ...change, nombre: name });
  if (!saved) return;
  const notice = name === nombre ? '' : t().nameTaken(nombre, name);
  if (notice) notify(notice);
  if (doc.enPapelera || (name === doc.nombre && carpeta === doc.carpeta)) return;
  // No se espera: con muchos documentos tarda, y el cambio de nombre ya está hecho.
  const after = docs.map((other) => (other === doc ? { ...doc, nombre: name, carpeta } : other));
  void import('../navigation/renameLinks').then(
    ({ updateLinks }) => updateLinks(docs, after, notice),
    () => {
      notify(t().loadFailed);
    },
  );
}

export async function renameDocument(id: DocumentId, name: string): Promise<void> {
  const nombre = cleanName(name);
  if (nombre) await place(id, { nombre });
}

export const moveDocument = (id: DocumentId, folder: string) =>
  place(id, { carpeta: cleanFolder(folder) });

export const setDocumentTags = (id: DocumentId, tags: string[]) =>
  patch(id, { etiquetas: cleanTags(tags) });

export const setFavorite = (id: DocumentId, favorito: boolean) => patch(id, { favorito });

export const setDocumentTheme = (id: DocumentId, temaId: string) => patch(id, { temaId });

export async function trashDocument(id: DocumentId): Promise<void> {
  if (isOpen(id) && !(await flush())) {
    notify(t().actionFailed);
    return;
  }
  await patch(id, { enPapelera: true });
}

export const restoreDocument = (id: DocumentId) => place(id, { enPapelera: false });

/** Borrado definitivo. La confirmación es cosa de la interfaz. */
export async function purge(
  ids: DocumentId[],
  options: { onlyTrashed: boolean } = { onlyTrashed: true },
): Promise<void> {
  await attempt(async () => {
    const open = ids.some(isOpen);
    // Lo que se ve en pantalla es lo que se borra: no puede quedar un guardado pendiente detrás.
    if (open) await flush();
    const purged = await purgeDocuments(ids, options);
    if (purged.some(isOpen)) await openLatest();
    await announceDocuments(purged);
    if (purged.length < ids.length) notify(t().notPurged(ids.length - purged.length));
  });
}

/** Conflictos: la parte que decide sobre lo que hay en Drive se descarga al usarla. */
const resolver = () => import('../sync/resolve');

export const keepDeleted = (id: DocumentId) =>
  attempt(async () => (await resolver()).keepBoth(id));

export const acceptDeletion = (id: DocumentId) =>
  attempt(async () => (await resolver()).acceptPurge(id));

export async function saveVersion(id: DocumentId): Promise<boolean> {
  const created = await attempt(async () => {
    if (isOpen(id)) await flush();
    return createSnapshot(id);
  });
  return created ?? false;
}

/** Devuelve los documentos cambiados, o null si no se ha podido. */
export const applyContents = (
  changes: ContentChange[],
  reason: SnapshotReason,
): Promise<DocumentId[] | null> =>
  attempt(async () => {
    const changed = await replaceContents(changes, reason);
    await announceDocuments(changed);
    return changed;
  });

export async function saveNow(): Promise<void> {
  if (!session.get().doc) return;
  if (await flush()) notify(t().savedNow);
}
