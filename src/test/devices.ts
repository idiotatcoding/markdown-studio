import { IDBFactory } from 'fake-indexeddb';
import { vi } from 'vitest';
import type { Content, Remote, RemoteFile } from '../sync/remote';
import type { ConflictResolution, DocumentTheme, MarkdownDocument, SyncConflict } from '../types';

type Operation = keyof Remote;

/** Carpeta de Drive en memoria. `before` permite fallar o cambiar algo justo antes de cada operación. */
export class FakeDrive {
  files = new Map<string, RemoteFile & { content: string; bytes: ArrayBuffer; trashed: boolean }>();
  before: (operation: Operation, target: string) => void | Promise<void> = () => undefined;
  log: string[] = [];
  private count = 0;

  private async step(operation: Operation, target = ''): Promise<void> {
    const name = this.files.get(target)?.name ?? target;
    this.log.push(`${operation} ${name}`.trim());
    await this.before(operation, name);
  }

  async write(id: string, description: string, data: Content): Promise<RemoteFile> {
    const { createHash } = await import('node:crypto');
    const file = this.files.get(id);
    if (!file) throw new Error('No existe');
    const bytes = await new Blob([data]).arrayBuffer();
    const content = new TextDecoder().decode(bytes);
    const sha256 = createHash('sha256').update(new Uint8Array(bytes)).digest('hex');
    this.files.set(id, { ...file, description, content, bytes, sha256 });
    return this.read(id);
  }

  add(name: string, description: string, content: Content): Promise<RemoteFile> {
    const id = `archivo-${String(++this.count).padStart(3, '0')}`;
    const empty = { description: '', content: '', bytes: new ArrayBuffer(0), trashed: false };
    this.files.set(id, { id, name, createdTime: id, ...empty });
    return this.write(id, description, content);
  }

  private read(id: string): RemoteFile {
    const file = this.files.get(id);
    if (!file) throw new Error('No existe');
    const { name, description, sha256, createdTime } = file;
    return { id, name, description, createdTime, ...(sha256 ? { sha256 } : {}) };
  }

  remote: Remote = {
    list: async () => {
      await this.step('list');
      return [...this.files.values()].filter(({ trashed }) => !trashed).map(({ id }) => this.read(id));
    },
    get: async (id) => {
      await this.step('get', id);
      return this.files.get(id)?.trashed === false ? this.read(id) : null;
    },
    download: async (id) => {
      await this.step('download', id);
      return this.files.get(id)?.content ?? '';
    },
    downloadBytes: async (id) => {
      await this.step('download', id);
      return this.files.get(id)?.bytes ?? new ArrayBuffer(0);
    },
    create: async (name, description, content) => {
      await this.step('create', name);
      return this.add(name, description, content);
    },
    update: async (id, description, content) => {
      await this.step('update', id);
      return this.write(id, description, content);
    },
    trash: async (id) => {
      await this.step('trash', id);
      const file = this.files.get(id);
      if (file) file.trashed = true;
    },
  };

  /** Nombres de los archivos que no están en la papelera. */
  names = (): string[] =>
    [...this.files.values()].flatMap(({ name, trashed }) => (trashed ? [] : [name])).sort();

  /** Archivo vigente de un documento. */
  document(id: string) {
    const file = [...this.files.values()].find(
      ({ name, trashed }) => name === `${id}.md` && !trashed,
    );
    if (!file) return undefined;
    const meta = JSON.parse(file.description) as { revision: number; nombre: string };
    return { ...file, meta };
  }
}

/** Dispositivo con su propia base de datos y su propia copia de los módulos. */
export async function createDevice(drive: FakeDrive) {
  vi.resetModules();
  globalThis.indexedDB = new IDBFactory();
  const [database, repository, store, engine, model, hash, vault, restoring, format, assets, maintenance] = await Promise.all([
    import('../storage/database'),
    import('../documents/repository'),
    import('../sync/store'),
    import('../sync/engine'),
    import('../documents/model'),
    import('../storage/hash'),
    import('../backup/vault'),
    import('../backup/import'),
    import('../backup/format'),
    import('../storage/assets'),
    import('../documents/maintenance'),
  ]);
  await database.openDatabase(); // Con la suya abierta, ya no depende de `globalThis`.

  const get = async (id: string) => {
    const doc = await repository.getDocument(id);
    if (!doc) throw new Error('El documento no está');
    return doc;
  };
  const conflicts = async () =>
    ((await (await database.openDatabase()).get('meta', 'sync-conflicts'))?.value ??
      []) as SyncConflict[];
  const conflictOf = async (id: string) => {
    const conflict = (await conflicts()).find(({ docId }) => docId === id);
    if (!conflict) throw new Error('No hay conflicto');
    return conflict;
  };
  const remotesOf = async (id: string) => {
    const conflict = (await conflicts()).find(({ docId }) => docId === id);
    return conflict?.kind === 'deletion' ? conflict.remotes : [];
  };

  return {
    ...repository,
    get,
    conflicts,
    texts: async () =>
      (await repository.getAllDocuments()).map(({ contenido }) => contenido).sort(),
    tombstones: store.getTombstones,
    async create(contenido: string, fields: Partial<MarkdownDocument> = {}) {
      const doc = await model.buildDocument({ nombre: 'Nota', ...fields, contenido });
      await repository.addDocuments([{ ...doc, modificado: doc.creado + 1 }]);
      return doc.id;
    },
    async edit(id: string, contenido: string) {
      const doc = await get(id);
      return repository.saveText({
        doc: model.summarize(doc),
        text: contenido,
        hash: await hash.sha256(contenido),
        base: doc.contentHash,
        copyName: 'copia',
      });
    },
    async purge(id: string) {
      await repository.patchDocument(id, { enPapelera: true });
      await repository.purgeDocuments([id], { onlyTrashed: true });
    },
    /** Repite mientras haga falta, como la aplicación. */
    async sync({ busy = [] as string[], passes = 3 } = {}) {
      const removed: string[] = [];
      let result = { changed: [] as string[], images: [] as string[], failed: 0, again: true };
      for (let pass = 0; result.again && pass < passes; pass++) {
        const run = await new engine.Synchronizer({
          remote: drive.remote,
          signal: new AbortController().signal,
          conflicts: await conflicts(),
          isBusy: (id) => busy.includes(id),
          names: { untitled: 'Sin título', copy: (name) => `${name} (copia)` },
          onProgress: () => undefined,
        }).run();
        removed.push(...run.removed);
        result = run;
      }
      return { ...result, removed };
    },
    /** `Conservar` */
    async keep(id: string) {
      const remotes = await remotesOf(id);
      const copies = await Promise.all(
        remotes.map(async ({ fileId, meta }) =>
          model.buildDocument({
            nombre: meta.nombre,
            contenido: await drive.remote.download(fileId),
          }),
        ),
      );
      return store.keepDeleted(id, remotes, copies);
    },
    /** `Aceptar el borrado` */
    accept: async (id: string) => store.acceptDeletion(id, await remotesOf(id)),
    async resolve(id: string, resolution: ConflictResolution) {
      const conflict = await conflictOf(id);
      if (conflict.kind !== 'version') throw new Error(conflict.kind);
      const { contenido } = conflict;
      const text = { contenido, contentHash: await hash.sha256(contenido) };
      return store.resolveVersions(conflict, resolution, {
        nombre: (name) => `${name} (copia)`,
        text,
      });
    },
    backup: async () => (await vault.createBackup()).file,
    async restore(file: Blob) {
      const backup = await format.parseBackup(file);
      if (typeof backup === 'string') throw new Error(backup);
      return restoring.importBackup(backup, {
        settings: false,
        untitled: 'Sin título',
        damaged: (name) => name,
      });
    },
    relink: (folderId: string) => store.setLink({ account: 'cuenta', folderId }),
    /** Guarda una imagen y un documento que la usa. */
    async createWithImage(bytes: string, type = 'image/png') {
      const image = await assets.saveAsset(new Blob([bytes], { type }), 'foto');
      const doc = await model.buildDocument({ nombre: 'Nota', contenido: `![foto](asset:${image})` });
      await repository.addDocuments([{ ...doc, modificado: doc.creado + 1 }]);
      return { id: doc.id, image };
    },
    async image(id: string) {
      const asset = await assets.getAsset(id);
      return asset && { ...asset, data: await new Blob([asset.data]).text() };
    },
    cleanUp: maintenance.cleanUp,
    /** Nombres de los temas propios. */
    themes: async () => {
      const themes = await (await database.openDatabase()).getAll('themes');
      return themes.map(({ nombre }) => nombre).sort();
    },
    theme: async (id: string) => (await database.openDatabase()).get('themes', id),
    putTheme: (theme: DocumentTheme) =>
      database.write(async (tx) => {
        await tx.objectStore('themes').put(theme);
        await database.markPending(tx, `theme:${theme.id}`);
      }),
    deleteTheme: (id: string) =>
      database.write(async (tx) => {
        await tx.objectStore('themes').delete(id);
        await database.clearPending(tx, `theme:${id}`);
      }),
    pending: async () =>
      (await (await database.openDatabase()).getAllKeys('meta')).filter((key) =>
        key.startsWith('pending:'),
      ),
  };
}

export type Device = Awaited<ReturnType<typeof createDevice>>;
