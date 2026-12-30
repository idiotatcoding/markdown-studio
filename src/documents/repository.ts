import { DAY } from '../state/time';
import {
  clearPending,
  markPending,
  openDatabase,
  read,
  write,
  type WriteTx,
} from '../storage/database';
import type {
  DocumentId,
  DocumentSummary,
  MarkdownDocument,
  Sha256,
  Snapshot,
  SnapshotReason,
} from '../types';
import { isLargeChange } from './model';

export const MAX_SNAPSHOTS = 50;
export const SNAPSHOT_DAYS = 90;

export async function getDocument(id: DocumentId): Promise<MarkdownDocument | undefined> {
  return (await openDatabase()).get('docs', id);
}

export async function getAllDocuments(): Promise<MarkdownDocument[]> {
  return (await openDatabase()).getAll('docs');
}

/** Documentos con lápida que siguen aquí: tienen un conflicto de borrado sin resolver. */
export const getTombstonedIds = (): Promise<Set<DocumentId>> =>
  read(async (tx) => {
    const keys = await tx.objectStore('tombstones').getAllKeys();
    return new Set(keys.map(([docId]) => docId));
  });

/** El modificado más tarde, sin contar la papelera. */
export const getLatestDocument = (): Promise<MarkdownDocument | undefined> =>
  read(async (tx) => {
    let cursor = await tx.objectStore('docs').index('modificado').openCursor(null, 'prev');
    while (cursor?.value.enPapelera) cursor = await cursor.continue();
    return cursor?.value;
  });

const INITIALIZED = 'initialized';

export const isFirstUse = async (): Promise<boolean> =>
  (await (await openDatabase()).get('meta', INITIALIZED)) === undefined;

/**
 * Crea el primer documento si todavía no hay ninguno. No cuenta como cambio sin respaldar: la
 * persona no ha escrito nada.
 */
export const createInitialDocument = (doc: MarkdownDocument): Promise<void> =>
  write(async (tx) => {
    await tx.objectStore('meta').put({ key: INITIALIZED, value: true });
    let cursor = await tx.objectStore('docs').openCursor();
    while (cursor?.value.enPapelera) cursor = await cursor.continue();
    if (!cursor) await tx.objectStore('docs').add(doc);
  });

export const addDocuments = (docs: MarkdownDocument[]): Promise<void> =>
  write(async (tx) => {
    for (const doc of docs) {
      await tx.objectStore('docs').add(doc);
      await markPending(tx, `doc:${doc.id}`);
    }
  });

export type Patch = Partial<
  Pick<MarkdownDocument, 'nombre' | 'carpeta' | 'etiquetas' | 'favorito' | 'enPapelera' | 'temaId'>
>;

/** Cambia los datos del documento sin tocar el texto, que puede estar guardándose a la vez. */
export const patchDocument = (id: DocumentId, patch: Patch): Promise<boolean> =>
  write((tx) => applyPatch(tx, id, patch));

/** Como `patchDocument`, con varios. Todo o nada. */
export const patchDocuments = (patches: ReadonlyMap<DocumentId, Patch>): Promise<void> =>
  write(async (tx) => {
    for (const [id, patch] of patches) await applyPatch(tx, id, patch);
  });

async function applyPatch(tx: WriteTx, id: DocumentId, patch: Patch): Promise<boolean> {
  const doc = await tx.objectStore('docs').get(id);
  if (!doc) return false;
  const next: MarkdownDocument = { ...doc, ...patch };
  if (patch.nombre !== undefined) next.modificado = Date.now();
  if (patch.enPapelera) next.deletedAt = Date.now();
  else if (patch.enPapelera === false) delete next.deletedAt;
  await tx.objectStore('docs').put(next);
  await markPending(tx, `doc:${id}`);
  return true;
}

async function hasTombstone(tx: WriteTx, id: DocumentId): Promise<boolean> {
  return (await tx.objectStore('tombstones').getKey(tombstonesOf(id))) !== undefined;
}

const tombstonesOf = (id: DocumentId) => IDBKeyRange.bound([id], [id, []]);

export interface SaveRequest {
  doc: DocumentSummary;
  text: string;
  hash: Sha256;
  /** Hash del texto sobre el que se ha escrito. */
  base: Sha256;
  /** Hash de un texto propio que se estaba guardando: también vale como base. */
  saving?: Sha256;
  /** Nombre de la copia si otra pestaña ha guardado algo distinto. */
  copyName: string;
}

/**
 * `copy`: otra pestaña había cambiado el texto, así que este queda en un documento nuevo.
 * `deleted`: el documento se borró en otra pestaña, pero quedaba texto sin guardar. Se conserva con
 * su lápida hasta que la persona decida.
 * `gone`: se borró y no quedaba nada sin guardar.
 */
export type SaveResult =
  { kind: 'saved' | 'copy' | 'deleted'; doc: MarkdownDocument } | { kind: 'gone' };

export const saveText = ({
  doc,
  text,
  hash,
  base,
  saving,
  copyName,
}: SaveRequest): Promise<SaveResult> => {
  const copyId = crypto.randomUUID();
  return write(async (tx) => {
    const docs = tx.objectStore('docs');
    const now = Date.now();
    const current = await docs.get(doc.id);
    if (current?.contentHash === hash) return { kind: 'saved', doc: current };
    if (!current && hash === base) return { kind: 'gone' };

    const content = { contenido: text, contentHash: hash, modificado: now };
    let kind: 'saved' | 'copy' | 'deleted' = 'saved';
    let next: MarkdownDocument;
    if (!current) {
      next = { ...doc, ...content };
      if (await hasTombstone(tx, doc.id)) kind = 'deleted';
    } else if (current.contentHash !== base && current.contentHash !== saving) {
      kind = 'copy';
      next = { ...withoutBase(current), ...content, id: copyId, nombre: copyName, creado: now };
    } else {
      next = { ...current, ...content };
      if (isLargeChange(current.contenido, text)) await addSnapshot(tx, current, 'large-change');
    }
    await docs.put(next);
    await markPending(tx, `doc:${next.id}`);
    return { kind, doc: next };
  });
};

/** El mismo documento, como si nunca se hubiera sincronizado. */
export function withoutBase(doc: MarkdownDocument): MarkdownDocument {
  const next = { ...doc };
  delete next.baseRevision;
  delete next.baseHash;
  delete next.baseData;
  delete next.uploading;
  return next;
}

/** Versión sincronizada que cubre una lápida. */
export interface Version {
  revision: number;
  hash: Sha256 | '';
}

/** Una lápida no se modifica: si ya existe la misma, se queda como está. */
export async function addTombstone(
  tx: WriteTx,
  docId: DocumentId,
  { revision, hash }: Version,
): Promise<void> {
  const tombstones = tx.objectStore('tombstones');
  if (await tombstones.getKey([docId, revision, hash])) return;
  await tombstones.add({ docId, revision, hash, purgedAt: Date.now() });
}

/** Lo que Drive puede tener de este documento: su base y, si se cortó una subida, también esa. */
export const syncedVersions = ({ baseRevision, baseHash, uploading }: MarkdownDocument): Version[] => [
  { revision: baseRevision ?? 0, hash: baseHash ?? '' },
  ...(uploading ? [uploading] : []),
];

/** Donde se guarda lo que se sabe de las tarjetas de un documento. */
export const cardsKey = (id: DocumentId): string => `cards:${id}`;

/** Elimina el documento y lo que depende de él. La lápida la crea quien llama, en la misma transacción. */
export async function removeDocument(tx: WriteTx, id: DocumentId): Promise<void> {
  await tx.objectStore('docs').delete(id);
  const snapshots = tx.objectStore('snapshots');
  for (const key of await snapshots.index('docId').getAllKeys(id)) await snapshots.delete(key);
  await tx.objectStore('meta').delete(cardsKey(id));
  await clearPending(tx, `doc:${id}`);
}

/**
 * Borrado definitivo en una sola transacción: crea la lápida y elimina el documento y sus
 * versiones. Devuelve los borrados. Lo que se haya restaurado entretanto en otra pestaña se respeta.
 */
export const purgeDocuments = (
  ids: DocumentId[],
  { onlyTrashed }: { onlyTrashed: boolean },
): Promise<DocumentId[]> =>
  write(async (tx) => {
    const purged: DocumentId[] = [];
    for (const id of ids) {
      const doc = await tx.objectStore('docs').get(id);
      if (!doc || (onlyTrashed && !doc.enPapelera)) continue;
      for (const version of syncedVersions(doc)) await addTombstone(tx, id, version);
      await removeDocument(tx, id);
      purged.push(id);
    }
    return purged;
  });

/** Conflicto de borrado, opción `Conservar`: el contenido y sus versiones pasan a un `id` nuevo. */
export async function moveToNewId(
  tx: WriteTx,
  doc: MarkdownDocument,
  newId: DocumentId,
): Promise<MarkdownDocument> {
  const next: MarkdownDocument = {
    ...withoutBase(doc),
    id: newId,
    enPapelera: false,
    modificado: Date.now(),
  };
  delete next.deletedAt;
  for (const version of syncedVersions(doc)) await addTombstone(tx, doc.id, version);
  await tx.objectStore('docs').add(next);
  await tx.objectStore('docs').delete(doc.id);
  const snapshots = tx.objectStore('snapshots');
  for (const snapshot of await snapshots.index('docId').getAll(doc.id)) {
    await snapshots.put({ ...snapshot, docId: newId });
  }
  const meta = tx.objectStore('meta');
  const cards = await meta.get(cardsKey(doc.id));
  if (cards) await meta.put({ ...cards, key: cardsKey(newId) });
  await meta.delete(cardsKey(doc.id));
  await clearPending(tx, `doc:${doc.id}`);
  await markPending(tx, `doc:${newId}`);
  return next;
}

const newestFirst = (a: Snapshot, b: Snapshot) => b.creado - a.creado;

/**
 * Las que sobran: automáticas antiguas y, por encima del máximo, primero las automáticas más
 * viejas y después las manuales.
 */
export function expiredSnapshots(snapshots: Snapshot[], now: number): Snapshot[] {
  const automatic = (snapshot: Snapshot) => snapshot.reason !== 'manual';
  const old = snapshots.filter(
    (snapshot) => automatic(snapshot) && now - snapshot.creado > SNAPSHOT_DAYS * DAY,
  );
  const rest = snapshots.filter((snapshot) => !old.includes(snapshot)).sort(newestFirst);
  const byPriority = [
    ...rest.filter((snapshot) => !automatic(snapshot)),
    ...rest.filter(automatic),
  ];
  return [...old, ...byPriority.slice(MAX_SNAPSHOTS)];
}

/** Guarda la versión actual, salvo que ya sea la última guardada, y aplica la retención. */
export async function addSnapshot(
  tx: WriteTx,
  doc: MarkdownDocument,
  reason: SnapshotReason,
): Promise<boolean> {
  const store = tx.objectStore('snapshots');
  const existing = (await store.index('docId').getAll(doc.id)).sort(newestFirst);
  if (existing[0]?.contentHash === doc.contentHash) return false;
  const snapshot: Snapshot = {
    id: crypto.randomUUID(),
    docId: doc.id,
    contenido: doc.contenido,
    contentHash: doc.contentHash,
    reason,
    // Dos en el mismo milisegundo se desordenarían.
    creado: Math.max(Date.now(), (existing[0]?.creado ?? 0) + 1),
  };
  await store.add(snapshot);
  for (const { id } of expiredSnapshots([snapshot, ...existing], Date.now())) {
    // La recién creada no se descarta aunque haya 50 manuales.
    if (id !== snapshot.id) await store.delete(id);
  }
  return true;
}

export const createSnapshot = (id: DocumentId): Promise<boolean> =>
  write(async (tx) => {
    const doc = await tx.objectStore('docs').get(id);
    return doc ? addSnapshot(tx, doc, 'manual') : false;
  });

export const getSnapshots = async (id: DocumentId): Promise<Snapshot[]> =>
  (await (await openDatabase()).getAllFromIndex('snapshots', 'docId', id)).sort(newestFirst);

export interface ContentChange {
  id: DocumentId;
  contenido: string;
  contentHash: Sha256;
  /** Texto sobre el que se calculó el cambio. Si ya es otro, el documento se deja como está. */
  base: Sha256;
}

/** Sustituye el texto de varios documentos y guarda antes una versión de cada uno. Todo o nada. */
export const replaceContents = (
  changes: ContentChange[],
  reason: SnapshotReason,
): Promise<DocumentId[]> =>
  write(async (tx) => {
    const changed: DocumentId[] = [];
    for (const { id, contenido, contentHash, base } of changes) {
      const doc = await tx.objectStore('docs').get(id);
      if (doc?.contentHash !== base) continue;
      await addSnapshot(tx, doc, reason);
      // Actualizar los enlaces no es trabajo de la persona: no cambia el orden de la lista.
      const modificado = reason === 'before-rename' ? doc.modificado : Date.now();
      await tx.objectStore('docs').put({ ...doc, contenido, contentHash, modificado });
      await markPending(tx, `doc:${id}`);
      changed.push(id);
    }
    return changed;
  });
