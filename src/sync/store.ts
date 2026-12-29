import {
  addSnapshot,
  addTombstone,
  moveToNewId,
  removeDocument,
  syncedVersions,
  type Version,
  withoutBase,
} from '../documents/repository';
import {
  clearPending,
  markPending,
  PENDING_PREFIX,
  read,
  type ReadTx,
  write,
  type WriteTx,
} from '../storage/database';
import type {
  DocumentId,
  DocumentTheme,
  DriveLink,
  DriveSettings,
  MarkdownDocument,
  PendingChange,
  RemoteDocument,
  RemoteMetadata,
  Sha256,
  StoredAsset,
  SyncConflict,
  SyncedData,
  Timestamp,
  Tombstone,
} from '../types';
import { covers, dataOf } from './metadata';
import { hasPendingWork, sameData } from './plan';
import { CONFLICTS_KEY, parseSettings, SETTINGS_KEY } from './state';

const LINK_KEY = 'drive-link';
const THEMES_KEY = 'drive-themes';
const UNUSED_KEY = 'drive-unused-images';
/** Lápidas que no se publican hasta que Drive tenga los documentos que las sustituyen. */
const WAITING_KEY = 'tombstones-waiting';
type Waiting = Record<DocumentId, DocumentId[]>;

/* Ajustes y conflictos */

export const updateSettings = (patch: Partial<DriveSettings>): Promise<DriveSettings> =>
  write(async (tx) => {
    const meta = tx.objectStore('meta');
    const value = { ...parseSettings((await meta.get(SETTINGS_KEY))?.value), ...patch };
    await meta.put({ key: SETTINGS_KEY, value });
    return value;
  });

const conflictsIn = async (tx: WriteTx): Promise<SyncConflict[]> =>
  ((await tx.objectStore('meta').get(CONFLICTS_KEY))?.value as SyncConflict[] | undefined) ?? [];

export const saveConflicts = (conflicts: SyncConflict[]): Promise<void> =>
  write(async (tx) => {
    await tx.objectStore('meta').put({ key: CONFLICTS_KEY, value: conflicts });
  });

async function dropConflict(tx: WriteTx, docId: DocumentId): Promise<void> {
  const value = (await conflictsIn(tx)).filter((conflict) => conflict.docId !== docId);
  await tx.objectStore('meta').put({ key: CONFLICTS_KEY, value });
}

/** Con otra cuenta u otra carpeta, lo sincronizado hasta ahora no vale como punto de partida. */
export const setLink = (link: DriveLink): Promise<boolean> =>
  write(async (tx) => {
    const meta = tx.objectStore('meta');
    const known = (await meta.get(LINK_KEY))?.value as DriveLink | undefined;
    if (known?.account === link.account && known.folderId === link.folderId) return false;
    for (let item = await tx.objectStore('docs').openCursor(); item; item = await item.continue()) {
      const { baseRevision, uploading } = item.value;
      if (baseRevision !== undefined || uploading) await item.update(withoutBase(item.value));
    }
    await meta.put({ key: CONFLICTS_KEY, value: [] });
    await meta.delete(THEMES_KEY);
    await meta.delete(UNUSED_KEY);
    await meta.put({ key: LINK_KEY, value: link });
    return true;
  });

export const getLink = (): Promise<DriveLink | undefined> =>
  read(async (tx) => (await tx.objectStore('meta').get(LINK_KEY))?.value as DriveLink | undefined);

/* Lápidas */

export const getTombstones = (): Promise<Tombstone[]> =>
  read((tx) => tx.objectStore('tombstones').getAll());

/** Las que se pueden publicar ya. */
export const getPublishable = (): Promise<Tombstone[]> =>
  read(async (tx) => {
    const waiting =
      ((await tx.objectStore('meta').get(WAITING_KEY))?.value as Waiting | undefined) ?? {};
    const blocked = new Set<DocumentId>();
    for (const [docId, replacements] of Object.entries(waiting)) {
      for (const id of replacements) {
        const doc = await tx.objectStore('docs').get(id);
        // Si ya no está aquí, se borró después: no hay nada que esperar.
        if (doc && doc.baseRevision === undefined) blocked.add(docId);
      }
    }
    return (await tx.objectStore('tombstones').getAll()).filter(({ docId }) => !blocked.has(docId));
  });

async function waitFor(tx: WriteTx, docId: DocumentId, replacements: DocumentId[]): Promise<void> {
  const meta = tx.objectStore('meta');
  const known = ((await meta.get(WAITING_KEY))?.value as Waiting | undefined) ?? {};
  const value: Waiting = { ...known, [docId]: [...(known[docId] ?? []), ...replacements] };
  await meta.put({ key: WAITING_KEY, value });
}

/**
 * Guarda las lápidas que vienen de Drive y elimina los documentos que cubren, salvo los que tienen
 * cambios sin sincronizar: esos quedan en conflicto. Devuelve los eliminados.
 */
export const applyTombstones = (
  remote: Tombstone[],
): Promise<Pick<MarkdownDocument, 'id' | 'nombre'>[]> =>
  write(async (tx) => {
    const store = tx.objectStore('tombstones');
    for (const tombstone of remote) {
      const { docId, revision, hash } = tombstone;
      if (!(await store.getKey([docId, revision, hash]))) await store.add(tombstone);
    }
    const removed: Pick<MarkdownDocument, 'id' | 'nombre'>[] = [];
    const all = await store.getAll();
    for (const docId of new Set(all.map((tombstone) => tombstone.docId))) {
      const doc = await tx.objectStore('docs').get(docId);
      if (!doc || hasPendingWork(doc)) continue;
      const [version] = syncedVersions(doc);
      if (!version || !all.some((other) => other.docId === docId && covers(other, version))) continue;
      await removeDocument(tx, docId);
      removed.push({ id: docId, nombre: doc.nombre });
    }
    return removed;
  });

/* Subidas y descargas */

/** Una subida que se cortó pudo llegar a Drive. Se comprueba antes de decidir nada más. */
export const settleUploads = (remotes: readonly RemoteDocument[]): Promise<void> =>
  write(async (tx) => {
    for (let item = await tx.objectStore('docs').openCursor(); item; item = await item.continue()) {
      const { uploading, ...doc } = item.value;
      if (!uploading) continue;
      const arrived = remotes.some(
        ({ docId, meta }) =>
          docId === doc.id &&
          meta.revision === uploading.revision &&
          meta.contentHash === uploading.hash,
      );
      await item.update({ ...doc, ...(arrived ? baseFrom(uploading) : {}) });
    }
  });

type Uploading = NonNullable<MarkdownDocument['uploading']>;

const baseFrom = ({ revision, hash, data }: Uploading) => ({
  baseRevision: revision,
  baseHash: hash,
  baseData: data,
});

/** Anota lo que se va a subir. null si el documento ya no está o se ha borrado. */
export const reserveUpload = (id: DocumentId, revision: number): Promise<MarkdownDocument | null> =>
  write(async (tx) => {
    const doc = await tx.objectStore('docs').get(id);
    if (!doc) return null;
    const next = { ...doc, uploading: { revision, hash: doc.contentHash, data: dataOf(doc) } };
    await tx.objectStore('docs').put(next);
    return next;
  });

/** Lo subido pasa a ser la base. Lo que se haya cambiado durante la subida sigue pendiente. */
export const finishUpload = (id: DocumentId, startedAt: Timestamp): Promise<void> =>
  write(async (tx) => {
    const doc = await tx.objectStore('docs').get(id);
    // Si se ha borrado entretanto, su lápida ya cubre también esta subida.
    if (!doc?.uploading) return;
    const { uploading, ...rest } = doc;
    await tx.objectStore('docs').put({ ...rest, ...baseFrom(uploading) });
    // Lo sincronizado cuenta como respaldado.
    if (doc.contentHash === uploading.hash && sameData(doc, uploading.data)) {
      await clearPending(tx, `doc:${id}`);
    } else {
      const value: PendingChange = { since: startedAt, last: Date.now() };
      await tx.objectStore('meta').put({ key: `${PENDING_PREFIX}doc:${id}`, value });
    }
  });

/** La subida no se ha llegado a enviar. */
export const cancelUpload = (id: DocumentId): Promise<void> =>
  write(async (tx) => {
    const doc = await tx.objectStore('docs').get(id);
    if (!doc?.uploading) return;
    const next = { ...doc };
    delete next.uploading;
    await tx.objectStore('docs').put(next);
  });

export interface Text {
  contenido: string;
  contentHash: Sha256;
}

/** Añade un documento de Drive. false si entretanto ha aparecido aquí o se ha borrado. */
export const addRemoteDocument = (doc: MarkdownDocument): Promise<boolean> =>
  write(async (tx) => {
    const range = IDBKeyRange.bound([doc.id], [doc.id, []]);
    if (await tx.objectStore('tombstones').getKey(range)) return false;
    if (await tx.objectStore('docs').getKey(doc.id)) return false;
    await tx.objectStore('docs').add(doc);
    return true;
  });

/** Sin contar como sincronizado: es texto que solo está aquí hasta que se suba. */
export const addLocalDocument = (doc: MarkdownDocument): Promise<void> =>
  write(async (tx) => {
    await tx.objectStore('docs').add(doc);
    await markPending(tx, `doc:${doc.id}`);
  });

/** Datos del documento con los que quedan en Drive como base. */
export function rebase(
  doc: MarkdownDocument,
  data: SyncedData,
  { meta, baseHash = meta.contentHash }: { meta: RemoteMetadata; baseHash?: Sha256 },
): MarkdownDocument {
  const next = { ...doc, ...data, baseRevision: meta.revision, baseHash, baseData: dataOf(meta) };
  if (!data.enPapelera) delete next.deletedAt;
  return next;
}

export interface Merge {
  /** null si se mantiene el texto de aquí. */
  text: Text | null;
  data: SyncedData;
  modificado: Timestamp;
  meta: RemoteMetadata;
  /** Queda algo por subir. */
  upload: boolean;
}

/**
 * Aplica lo que viene de Drive. Si el documento ha cambiado desde que se decidió, no toca nada y
 * devuelve false. Antes de sustituir un texto guarda una versión.
 */
export const applyMerge = (
  expected: MarkdownDocument,
  { text, data, modificado, meta, upload }: Merge,
): Promise<boolean> =>
  write(async (tx) => {
    const doc = await tx.objectStore('docs').get(expected.id);
    if (doc?.contentHash !== expected.contentHash || !sameData(doc, expected)) return false;
    if (text) await addSnapshot(tx, doc, 'before-sync');
    const next = rebase({ ...doc, ...text, modificado }, data, { meta });
    await tx.objectStore('docs').put(next);
    if (!upload) await clearPending(tx, `doc:${doc.id}`);
    return true;
  });

/* Decisiones de la persona */

const versionOf = ({ meta }: RemoteDocument): Version => ({
  revision: meta.revision,
  hash: meta.contentHash,
});

/**
 * `Conservar`: lo de aquí y lo de Drive pasan a documentos con `id` nuevo. En la misma transacción
 * se crean las lápidas que cubren las versiones que se mostraron, para no volver a preguntar.
 * Devuelve el documento que sustituye al de aquí, si lo había, y los añadidos.
 */
export const keepDeleted = (
  docId: DocumentId,
  remotes: readonly RemoteDocument[],
  /** Texto de cada versión de Drive, ya con su `id` nuevo. */
  copies: readonly MarkdownDocument[],
): Promise<{ moved: MarkdownDocument | null; added: MarkdownDocument[] }> => {
  const newId = crypto.randomUUID();
  return write(async (tx) => {
    const doc = await tx.objectStore('docs').get(docId);
    const moved = doc ? await moveToNewId(tx, doc, newId) : null;
    const added: MarkdownDocument[] = [];
    for (const copy of copies) {
      if ([moved, ...added].some((other) => other?.contentHash === copy.contentHash)) continue;
      await tx.objectStore('docs').add(copy);
      await markPending(tx, `doc:${copy.id}`);
      added.push(copy);
    }
    for (const remote of remotes) await addTombstone(tx, docId, versionOf(remote));
    await waitFor(
      tx,
      docId,
      [moved, ...added].flatMap((kept) => (kept ? [kept.id] : [])),
    );
    await dropConflict(tx, docId);
    return { moved, added };
  });
};

/** `Aceptar el borrado`: elimina lo de aquí y cubre también lo de Drive que se mostró. */
export const acceptDeletion = (
  docId: DocumentId,
  remotes: readonly RemoteDocument[],
): Promise<void> =>
  write(async (tx) => {
    const doc = await tx.objectStore('docs').get(docId);
    if (doc) {
      for (const version of syncedVersions(doc)) await addTombstone(tx, docId, version);
      await removeDocument(tx, docId);
    }
    for (const remote of remotes) await addTombstone(tx, docId, versionOf(remote));
    await dropConflict(tx, docId);
  });

/**
 * Conflicto entre dos versiones. El texto que no queda en el documento se guarda como versión o, al
 * duplicar, en un documento nuevo. Devuelve los `id` cambiados.
 */
export const resolveVersions = (
  conflict: Extract<SyncConflict, { kind: 'version' }>,
  resolution: 'keep-local' | 'keep-remote' | 'duplicate',
  copy: { nombre: (name: string) => string; text: Text },
): Promise<DocumentId[]> => {
  const copyId = crypto.randomUUID();
  const { docId, remote, contenido } = conflict;
  return write(async (tx) => {
    const docs = tx.objectStore('docs');
    const doc = await docs.get(docId);
    if (!doc) return [];
    await dropConflict(tx, docId);
    const { meta } = remote;
    const theirs = { ...doc, ...copy.text, modificado: meta.modificado };
    if (resolution === 'keep-local') {
      await addSnapshot(tx, doc, 'before-sync');
      await addSnapshot(tx, theirs, 'before-sync');
      await docs.put(rebase(doc, dataOf(doc), { meta }));
      return [docId];
    }
    await addSnapshot(tx, doc, 'before-sync');
    // Si Drive tenía otros saltos de línea, el texto guardado aquí es otro y habrá que subirlo.
    await docs.put(rebase(theirs, dataOf(meta), { meta }));
    if (contenido === copy.text.contenido) await clearPending(tx, `doc:${docId}`);
    if (resolution === 'keep-remote') return [docId];
    await docs.add({ ...withoutBase(doc), id: copyId, nombre: copy.nombre(doc.nombre) });
    await markPending(tx, `doc:${copyId}`);
    return [docId, copyId];
  });
};

/* Imágenes */

/** Imágenes que ya están en Drive: cuentan como respaldadas. */
export const markAssetsUploaded = (ids: readonly string[]): Promise<void> =>
  write(async (tx) => {
    for (const id of ids) await clearPending(tx, `asset:${id}`);
  });

export const getAssetIds = (): Promise<Set<string>> =>
  read(async (tx) => new Set(await tx.objectStore('assets').getAllKeys()));

/** Una imagen no cambia nunca: si ya está, no hay nada que hacer. */
export const addRemoteAsset = (asset: StoredAsset): Promise<void> =>
  write(async (tx) => {
    const store = tx.objectStore('assets');
    if ((await store.getKey(asset.id)) === undefined) await store.add(asset);
  });

/** Archivos de Drive sin uso y desde cuándo. Devuelve los que llevan así más de `limit`. */
export const trackUnused = (
  fileIds: readonly string[],
  now: Timestamp,
  limit: number,
): Promise<string[]> =>
  write(async (tx) => {
    const meta = tx.objectStore('meta');
    const known = ((await meta.get(UNUSED_KEY))?.value ?? {}) as Record<string, Timestamp>;
    const value = Object.fromEntries(fileIds.map((id) => [id, known[id] ?? now]));
    await meta.put({ key: UNUSED_KEY, value });
    return fileIds.filter((id) => now - (value[id] ?? now) > limit);
  });

/* Temas propios */

/** Lo último que este tema tuvo en común con Drive. */
export interface ThemeBase {
  /** Hash del tema de este dispositivo. */
  local: Sha256 | '';
  /** Versión del archivo de Drive. */
  remote: string;
  /** Versión que se estaba subiendo: si se cortó la conexión, pudo llegar. */
  sending?: string;
}
export type ThemeBases = Record<string, ThemeBase>;

const themeBases = async (tx: ReadTx | WriteTx): Promise<ThemeBases> =>
  ((await (tx as ReadTx).objectStore('meta').get(THEMES_KEY))?.value ?? {}) as ThemeBases;

export const readThemes = (): Promise<{ themes: DocumentTheme[]; bases: ThemeBases }> =>
  read(async (tx) => ({
    themes: await tx.objectStore('themes').getAll(),
    bases: await themeBases(tx),
  }));

async function putBase(tx: WriteTx, id: string, base: ThemeBase | null): Promise<void> {
  const others = Object.entries(await themeBases(tx)).filter(([other]) => other !== id);
  const value: ThemeBases = { ...Object.fromEntries(others), ...(base && { [id]: base }) };
  await tx.objectStore('meta').put({ key: THEMES_KEY, value });
}

export const saveThemeBase = (id: string, base: ThemeBase | null): Promise<void> =>
  write((tx) => putBase(tx, id, base));

const sameTheme = (a: DocumentTheme | undefined, b: DocumentTheme | undefined): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/** El tema está en Drive tal cual. Lo que se haya cambiado durante la subida sigue pendiente. */
export const finishTheme = (theme: DocumentTheme, base: ThemeBase): Promise<void> =>
  write(async (tx) => {
    await putBase(tx, theme.id, base);
    const current = await tx.objectStore('themes').get(theme.id);
    if (sameTheme(current, theme)) await clearPending(tx, `theme:${theme.id}`);
  });

/**
 * Deja aquí la versión de Drive, o quita el tema si es null. Si ha cambiado desde que se decidió, no
 * toca nada y devuelve false. `copy` conserva lo que había como otro tema.
 */
export const replaceTheme = (
  id: string,
  expected: DocumentTheme | undefined,
  next: DocumentTheme | null,
  base: ThemeBase | null,
  copy?: DocumentTheme,
): Promise<boolean> =>
  write(async (tx) => {
    const themes = tx.objectStore('themes');
    if (!sameTheme(await themes.get(id), expected)) return false;
    if (next) await themes.put(next);
    else await themes.delete(id);
    await clearPending(tx, `theme:${id}`);
    await putBase(tx, id, base);
    if (copy) {
      await themes.add(copy);
      await markPending(tx, `theme:${copy.id}`);
    }
    return true;
  });
