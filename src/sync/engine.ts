import { buildDocument, normalizeText } from '../documents/model';
import { getAllDocuments, getDocument } from '../documents/repository';
import { isWelcome } from '../documents/welcome';
import { welcomeEn } from '../documents/welcomeEn';
import { welcomeEs } from '../documents/welcomeEs';
import { logFailure } from '../state/log';
import { sha256 } from '../storage/hash';
import type {
  DocumentId,
  MarkdownDocument,
  RemoteDocument,
  RemoteMetadata,
  Sha256,
  SyncConflict,
  Tombstone,
} from '../types';
import {
  covers,
  dataOf,
  documentFile,
  metadataOf,
  parseMetadata,
  parseName,
  parseTombstone,
  serializeMetadata,
  serializeTombstone,
  tombstoneFile,
  tombstoneKey,
} from './metadata';
import { downloadImage, planImages, retireImages, uploadImage } from './images';
import { plan, sameData } from './plan';
import { isFatal, type Remote, type RemoteFile, SyncError } from './remote';
import {
  addLocalDocument,
  addRemoteDocument,
  applyMerge,
  applyTombstones,
  cancelUpload,
  finishUpload,
  getPublishable,
  getTombstones,
  rebase,
  reserveUpload,
  saveConflicts,
  settleUploads,
  type Text,
} from './store';
import { listThemes, syncTheme } from './themes';

const PARALLEL = 4;

export interface SyncOptions {
  remote: Remote;
  signal: AbortSignal;
  /** Los de la vez anterior: evita descargar de nuevo lo que no ha cambiado. */
  conflicts: readonly SyncConflict[];
  /** ¿Se está escribiendo en él? Su texto no se sustituye. */
  isBusy: (id: DocumentId) => boolean;
  names: { untitled: string; copy: (name: string) => string };
  onProgress: (done: number, total: number) => void;
}

export interface SyncResult {
  /** Documentos que han cambiado en este dispositivo. */
  changed: DocumentId[];
  /** Nombres de los que se borraron en otro. */
  removed: string[];
  conflicts: SyncConflict[];
  /** Imágenes descargadas. */
  images: string[];
  /** ¿Han cambiado los temas propios de este dispositivo? */
  themes: boolean;
  /** Documentos, imágenes y temas que han fallado; se reintentan la próxima vez. */
  failed: number;
  /** Algo cambió en Drive o aquí durante la sincronización: conviene repetirla. */
  again: boolean;
}

/** `damaged`: sus metadatos no se entienden y hay que volver a escribirlos. */
type Found = RemoteDocument & { damaged: boolean; createdTime: string };

/** La bienvenida o el documento en blanco que crea la aplicación, sin tocar: no se suben. */
const isUntouched = (doc: MarkdownDocument): boolean =>
  doc.baseRevision === undefined &&
  doc.creado === doc.modificado &&
  (doc.contenido === '' || isWelcome(doc.contenido, [welcomeEs, welcomeEn]));

async function toText(raw: string): Promise<Text> {
  const contenido = normalizeText(raw);
  return { contenido, contentHash: await sha256(contenido) };
}

async function inParallel<T>(items: readonly T[], work: (item: T) => Promise<void>): Promise<void> {
  const queue = [...items];
  const run = async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
  };
  const stopOnError = async () => {
    try {
      await run();
    } catch (error) {
      queue.length = 0;
      throw error;
    }
  };
  // Tras un fallo, los demás terminan lo que tienen entre manos y no empiezan nada más.
  const results = await Promise.allSettled(Array.from({ length: PARALLEL }, stopOnError));
  const failure = results.find((result) => result.status === 'rejected');
  if (failure) throw failure.reason;
}

/** Revisión que un archivo dañado no puede haber alcanzado: ninguna lápida lo cubre por revisión. */
const beyond = (tombstones: readonly Tombstone[]): number =>
  Math.max(0, ...tombstones.map(({ revision }) => revision)) + 1;

/**
 * Una sincronización completa, en el orden que exige el borrado definitivo: lista completa, lápidas,
 * publicarlas, retirar lo que cubren y, por último, el resto de los documentos. Las imágenes van al
 * final, porque pueden tardar: qué documentos las usan decide cuáles se suben y cuáles se descargan.
 */
export class Synchronizer {
  private readonly changed = new Set<DocumentId>();
  private readonly removed: string[] = [];
  private readonly images: string[] = [];
  private themes = false;
  private done = 0;
  private total = 0;
  private files: RemoteFile[] = [];
  private readonly conflicts: Map<DocumentId, SyncConflict>;
  private failed = 0;
  private again = false;
  private known: Tombstone[] = [];
  private readonly published = new Map<string, Tombstone>();
  private documents = new Map<DocumentId, Found[]>();

  constructor(private readonly options: SyncOptions) {
    this.conflicts = new Map(options.conflicts.map((conflict) => [conflict.docId, conflict]));
  }

  async run(): Promise<SyncResult> {
    try {
      await this.readAll();
      await this.publishAndRetire();
      await this.syncThemes();
      await this.syncDocuments();
      // Las lápidas de `Conservar` esperaban a que se subieran los documentos nuevos.
      await this.publishAndRetire();
      await this.syncImages();
    } finally {
      // También si se corta a la mitad: lo ya aplicado aquí tiene que verse.
      await saveConflicts([...this.conflicts.values()]);
    }
    return this.result();
  }

  result(): SyncResult {
    return {
      changed: [...this.changed],
      removed: this.removed,
      images: this.images,
      themes: this.themes,
      conflicts: [...this.conflicts.values()],
      failed: this.failed,
      again: this.again,
    };
  }

  /** Pasos 1 y 2. Si la lista falla o llega incompleta, no se ha tocado nada. */
  private async readAll(): Promise<void> {
    const files = await this.options.remote.list();
    this.files = files;
    const tombstones: Tombstone[] = [];
    const documents: { docId: DocumentId; file: RemoteFile }[] = [];
    for (const file of files) {
      const parsed = parseName(file.name);
      if (parsed?.kind === 'tombstone') tombstones.push(parseTombstone(parsed.docId, file.description));
      else if (parsed) documents.push({ docId: parsed.docId, file });
    }
    for (const tombstone of tombstones) this.published.set(tombstoneKey(tombstone), tombstone);
    this.documents = new Map();
    for (const { docId, file } of documents) {
      const own = tombstones.filter((tombstone) => tombstone.docId === docId);
      const found = await this.read(docId, file, own);
      this.documents.set(docId, [...(this.documents.get(docId) ?? []), found]);
    }
    await settleUploads([...this.documents.values()].flat());
    for (const { id, nombre } of await applyTombstones(tombstones)) {
      this.changed.add(id);
      this.removed.push(nombre);
    }
    this.known = await getTombstones();
  }

  private async read(docId: DocumentId, file: RemoteFile, tombstones: Tombstone[]): Promise<Found> {
    const { id: fileId, createdTime, sha256: actual } = file;
    const found = { docId, fileId, createdTime };
    const meta = parseMetadata(file.description);
    // El contenido manda sobre lo que diga la descripción: pudo editarse desde Drive.
    if (meta) {
      const contentHash: Sha256 = actual ? `sha256:${actual}` : meta.contentHash;
      return { ...found, damaged: false, meta: { ...meta, contentHash } };
    }
    const local = await getDocument(docId);
    const contentHash: Sha256 = actual
      ? `sha256:${actual}`
      : (await toText(await this.options.remote.download(fileId))).contentHash;
    const now = Date.now();
    const data = local?.baseData ?? {
      ...dataOf(await buildDocument({ nombre: this.options.names.untitled, contenido: '' })),
    };
    const revision = tombstones.some(({ hash }) => hash === contentHash)
      ? 0
      : tombstones.length > 0
        ? beyond(tombstones)
        : (local?.baseRevision ?? 0);
    return {
      ...found,
      damaged: true,
      meta: { ...data, creado: local?.creado ?? now, modificado: now, contentHash, revision },
    };
  }

  private isDeleted(docId: DocumentId): boolean {
    return this.known.some((tombstone) => tombstone.docId === docId);
  }

  private covered({ docId, meta }: RemoteDocument, tombstones: Iterable<Tombstone>): boolean {
    const version = { revision: meta.revision, hash: meta.contentHash };
    return [...tombstones].some(
      (tombstone) => tombstone.docId === docId && covers(tombstone, version),
    );
  }

  /** Pasos 3 y 4. Un archivo solo se retira con su lápida ya en Drive. */
  private async publishAndRetire(): Promise<void> {
    const { remote } = this.options;
    const missing = (await getPublishable()).filter(
      (tombstone) => !this.published.has(tombstoneKey(tombstone)),
    );
    await inParallel(missing, async (tombstone) => {
      await remote.create(tombstoneFile(tombstone.docId), serializeTombstone(tombstone), '');
      this.published.set(tombstoneKey(tombstone), tombstone);
    });

    const deleted = [...this.documents].filter(([docId]) => this.isDeleted(docId));
    await inParallel(deleted, async ([docId, versions]) => {
      const left: Found[] = [];
      for (const version of versions) {
        if (this.covered(version, this.published.values())) {
          if (await this.retire(version)) continue;
          this.again = true;
        } else if (!this.covered(version, this.known)) left.push(version);
      }
      this.documents.set(docId, left);
      // Otro dispositivo lo editó después de borrarlo: decide la persona, aunque aquí no haya copia.
      if (left.length > 0) {
        const remotes = left.map(({ fileId, meta }) => ({ docId, fileId, meta }));
        this.conflicts.set(docId, { kind: 'deletion', docId, remotes });
      } else this.conflicts.delete(docId);
    });
    for (const [docId, { kind }] of this.conflicts) {
      if (kind === 'deletion' && !this.documents.get(docId)?.length) this.conflicts.delete(docId);
    }
  }

  /** false si el archivo ha cambiado desde que se leyó la lista. */
  private async retire(version: Found): Promise<boolean> {
    const { remote } = this.options;
    const file = await remote.get(version.fileId);
    if (file) {
      const own = this.known.filter(({ docId }) => docId === version.docId);
      const current = await this.read(version.docId, file, own);
      if (!this.covered(current, this.published.values())) return false;
      await remote.trash(version.fileId);
    }
    return true;
  }

  /** Paso 5. */
  private async syncDocuments(): Promise<void> {
    let locals = (await getAllDocuments()).filter((doc) => !isUntouched(doc));
    const absent = ({ id }: MarkdownDocument) => !this.isDeleted(id) && !this.documents.has(id);
    if (locals.some(absent)) {
      // Que falte un archivo no significa que se haya borrado, pero su lápida puede haber llegado
      // después de leer la lista.
      await this.readAll();
      locals = (await getAllDocuments()).filter((doc) => !isUntouched(doc));
    }
    const ids = [...new Set([...locals.map(({ id }) => id), ...this.documents.keys()])].filter(
      (id) => !this.isDeleted(id),
    );
    for (const [docId, { kind }] of this.conflicts) {
      if (kind === 'version' && !ids.includes(docId)) this.conflicts.delete(docId);
    }
    await this.each(ids, (id) => this.syncDocument(id));
  }

  /** Uno que falla no impide sincronizar los demás. */
  private async each<T>(items: readonly T[], work: (item: T) => Promise<void>): Promise<void> {
    const { signal, onProgress } = this.options;
    this.total += items.length;
    onProgress(this.done, this.total);
    await inParallel(items, async (item) => {
      signal.throwIfAborted();
      try {
        await work(item);
      } catch (error) {
        if (isFatal(error)) throw error;
        logFailure('sync', error);
        this.failed++;
      }
      onProgress(++this.done, this.total);
    });
  }

  private async syncThemes(): Promise<void> {
    const { remote, names } = this.options;
    await this.each(await listThemes(this.files), (task) =>
      syncTheme(task, {
        remote,
        copyName: names.copy,
        repeat: () => {
          this.again = true;
        },
        changed: () => {
          this.themes = true;
        },
      }),
    );
  }

  private async syncImages(): Promise<void> {
    const { remote } = this.options;
    const { uploads, downloads, unused } = await planImages(this.files);
    await this.each(uploads, (id) => uploadImage(remote, id));
    await this.each(downloads, async (image) => {
      await downloadImage(remote, image);
      this.images.push(image.id);
    });
    // Con algo pendiente, aquí puede faltar un documento que las use.
    if (this.failed === 0 && !this.again && this.conflicts.size === 0) {
      await retireImages(remote, unused);
    }
  }

  private async syncDocument(id: DocumentId): Promise<void> {
    const local = await getDocument(id);
    const [main, ...extras] = this.documents.get(id)?.sort(latestVersionFirst) ?? [];
    if (!main) {
      if (local) await this.upload(id, null);
      return;
    }
    if (local) await this.syncBoth(local, main);
    else await this.download(main);
    for (const extra of extras) await this.dropExtra(main, extra);
  }

  private async syncBoth(local: MarkdownDocument, main: Found): Promise<void> {
    const { remote, isBusy } = this.options;
    const { id } = local;
    const next = plan(local, main.meta);
    if (next.kind === 'conflict') {
      const known = this.conflicts.get(id);
      const same =
        known?.kind === 'version' &&
        known.remote.fileId === main.fileId &&
        known.remote.meta.contentHash === main.meta.contentHash;
      const contenido = same ? known.contenido : normalizeText(await remote.download(main.fileId));
      const { docId, fileId, meta } = main;
      this.conflicts.set(id, { kind: 'version', docId, remote: { docId, fileId, meta }, contenido });
      return;
    }
    this.conflicts.delete(id);
    if (next.kind === 'none') {
      if (main.damaged) await this.upload(id, main);
      return;
    }

    const { takeText, data, modificado } = next;
    if (takeText && isBusy(id)) return;
    const text = takeText ? await toText(await remote.download(main.fileId)) : null;
    // Con otros saltos de línea, lo guardado aquí no es lo mismo que hay en Drive.
    const upload =
      next.upload || main.damaged || (text !== null && text.contentHash !== main.meta.contentHash);
    if (text && isBusy(id)) return;
    if (!(await applyMerge(local, { text, data, modificado, meta: main.meta, upload }))) {
      this.again = true;
      return;
    }
    if (text || !sameData(data, local)) this.changed.add(id);
    if (upload) await this.upload(id, main);
  }

  private async download(main: Found): Promise<void> {
    const text = await toText(await this.options.remote.download(main.fileId));
    const { meta } = main;
    const doc = await buildDocument({ ...dataOf(meta), ...text, id: main.docId });
    const { creado, modificado } = meta;
    const added = rebase({ ...doc, creado, modificado }, dataOf(meta), { meta });
    if (!(await addRemoteDocument(added))) {
      this.again = true;
      return;
    }
    this.changed.add(main.docId);
    if (main.damaged || text.contentHash !== meta.contentHash) await this.upload(main.docId, main);
  }

  /** Dos dispositivos pudieron crear el mismo documento a la vez. No se pierde ninguno de los textos. */
  private async dropExtra(main: Found, extra: Found): Promise<void> {
    const { remote, names } = this.options;
    if (extra.meta.contentHash !== main.meta.contentHash) {
      const { contenido, contentHash } = await toText(await remote.download(extra.fileId));
      const all = await getAllDocuments();
      if (!all.some((doc) => doc.contentHash === contentHash)) {
        const { nombre, carpeta, etiquetas, temaId } = extra.meta;
        const copy = await buildDocument({
          nombre: names.copy(nombre),
          contenido,
          carpeta,
          etiquetas,
          temaId,
        });
        await addLocalDocument(copy);
        this.changed.add(copy.id);
        // Antes de retirar el archivo, su texto tiene que estar en Drive con el `id` nuevo.
        await this.upload(copy.id, null);
      }
    }
    await remote.trash(extra.fileId);
  }

  private async upload(id: DocumentId, target: Found | null): Promise<void> {
    const { remote } = this.options;
    const local = await getDocument(id);
    if (!local) return;
    const revision = Math.max(local.baseRevision ?? 0, target?.meta.revision ?? 0) + 1;
    const startedAt = Date.now();
    const doc = await reserveUpload(id, revision);
    if (!doc) return;
    if (target) {
      // Drive no permite condicionar la escritura: se comprueba justo antes que nadie se adelantó.
      const file = await remote.get(target.fileId);
      const current = file && (await this.read(id, file, []));
      const same =
        current?.meta.contentHash === target.meta.contentHash &&
        (target.damaged || current.meta.revision === target.meta.revision);
      if (!same) {
        await cancelUpload(id);
        this.again = true;
        return;
      }
    }
    const meta: RemoteMetadata = metadataOf(doc, revision);
    const description = serializeMetadata(meta);
    const file = target
      ? await remote.update(target.fileId, description, doc.contenido)
      : await remote.create(documentFile(id), description, doc.contenido);
    if (file.sha256 && doc.contentHash !== `sha256:${file.sha256}`) throw new SyncError('unexpected');
    await finishUpload(id, startedAt);
    this.changed.add(id); // Ha dejado de estar pendiente.
  }
}

/** La revisión más alta y, entre iguales, el archivo más antiguo: todos los dispositivos eligen el mismo. */
const latestVersionFirst = (a: Found, b: Found): number =>
  b.meta.revision - a.meta.revision ||
  a.createdTime.localeCompare(b.createdTime) ||
  a.fileId.localeCompare(b.fileId);
