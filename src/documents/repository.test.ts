import { openDB } from 'idb';
import { beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, read, write } from '../storage/database';
import { sha256 } from '../storage/hash';
import { clearDatabase, contentOf, DAY, seed } from '../test/database';
import type { Asset, MarkdownDocument, Snapshot } from '../types';
import { cleanUp, UNUSED_DAYS } from './maintenance';
import { keepDeleted } from '../sync/store';
import { summarize } from './model';
import {
  createSnapshot,
  expiredSnapshots,
  getAllDocuments,
  getDocument,
  getSnapshots,
  getTombstonedIds,
  MAX_SNAPSHOTS,
  patchDocument,
  purgeDocuments,
  replaceContents,
  saveText,
} from './repository';

const save = async (doc: MarkdownDocument, text: string, base = doc.contentHash) =>
  saveText({ doc: summarize(doc), text, hash: await sha256(text), base, copyName: 'copia' });

const tombstones = () => read((tx) => tx.objectStore('tombstones').getAll());
const pending = async () =>
  (await read((tx) => tx.objectStore('meta').getAllKeys())).filter((key) =>
    key.startsWith('pending:'),
  );

it('migra la base de datos de la Fase 2 sin perder las imágenes', async () => {
  const old = await openDB('markdown-studio', 1, {
    upgrade: (db) => {
      db.createObjectStore('assets', { keyPath: 'id' });
    },
  });
  await old.add('assets', { id: 'imagen' });
  old.close();
  const db = await openDatabase();
  expect([...db.objectStoreNames]).toEqual([
    'assets',
    'docs',
    'meta',
    'snapshots',
    'themes',
    'tombstones',
  ]);
  expect(await db.getAllKeys('assets')).toEqual(['imagen']);
});

describe('almacén', () => {
  beforeEach(clearDatabase);

  it('lo que se escribió mientras se guardaba al cerrar no parece un conflicto', async () => {
    const doc = await seed();
    await save(doc, 'uno');
    // La base es la anterior: la pestaña se cerró sin saber que ese guardado había terminado.
    const saving = await sha256('uno');
    const request = { doc: summarize(doc), text: 'uno dos', hash: await sha256('uno dos') };
    const result = await saveText({ ...request, base: doc.contentHash, saving, copyName: 'copia' });
    expect(result.kind).toBe('saved');
    expect((await getAllDocuments()).map(({ contenido }) => contenido)).toEqual(['uno dos']);
  });

  it('una escritura que falla no deja nada a medias', async () => {
    const doc = await seed();
    await expect(
      write(async (tx) => {
        await tx.objectStore('docs').delete(doc.id);
        throw new Error('fallo');
      }),
    ).rejects.toThrow('fallo');
    expect(await contentOf(doc)).toBe('texto');
  });

  it('guarda el texto y conserva los datos cambiados mientras tanto', async () => {
    const doc = await seed({ baseRevision: 3 });
    await patchDocument(doc.id, { nombre: 'Otro', favorito: true });
    expect((await save(doc, 'nuevo')).kind).toBe('saved');
    expect(await getDocument(doc.id)).toMatchObject({
      nombre: 'Otro',
      favorito: true,
      contenido: 'nuevo',
      contentHash: await sha256('nuevo'),
      baseRevision: 3,
    });
  });

  it('si otra pestaña guardó otro texto, conserva los dos', async () => {
    const doc = await seed({ baseRevision: 3 });
    await save(doc, 'de la otra pestaña');
    const result = await save(doc, 'mío');
    if (result.kind !== 'copy') throw new Error(result.kind);
    expect(result.doc).toMatchObject({ nombre: 'copia', contenido: 'mío' });
    expect(result.doc).not.toHaveProperty('baseRevision');
    expect(await contentOf(doc)).toBe('de la otra pestaña');
    // El mismo texto en las dos no es un conflicto.
    expect((await save(doc, 'de la otra pestaña')).kind).toBe('saved');
    expect(await getAllDocuments()).toHaveLength(2);
  });

  it('guarda una versión antes de un cambio grande', async () => {
    const doc = await seed({ contenido: 'x'.repeat(2000) });
    await save(doc, 'y');
    const [snapshot] = await getSnapshots(doc.id);
    expect(snapshot).toMatchObject({ contenido: doc.contenido, reason: 'large-change' });
  });

  it('restaurar de la papelera quita la fecha', async () => {
    const doc = await seed();
    await patchDocument(doc.id, { enPapelera: true });
    expect((await getDocument(doc.id))?.deletedAt).toBeGreaterThan(0);
    await patchDocument(doc.id, { enPapelera: false });
    expect(await getDocument(doc.id)).not.toHaveProperty('deletedAt');
  });
});

describe('borrado definitivo', () => {
  beforeEach(clearDatabase);

  it('crea la lápida y elimina el documento, sus versiones y su aviso de backup', async () => {
    const hash = await sha256('sincronizado');
    const synced = await seed({ enPapelera: true, baseRevision: 4, baseHash: hash });
    const local = await seed({ enPapelera: true });
    const other = await seed();
    await Promise.all([synced, local, other].map(({ id }) => createSnapshot(id)));
    await patchDocument(local.id, { favorito: true });

    expect(await purgeDocuments([synced.id, local.id, other.id], { onlyTrashed: true })).toEqual([
      synced.id,
      local.id,
    ]);
    expect((await getAllDocuments()).map(({ id }) => id)).toEqual([other.id]);
    expect(await getSnapshots(synced.id)).toEqual([]);
    expect(await getSnapshots(other.id)).toHaveLength(1);
    expect(await pending()).toEqual([]);

    const stored = await tombstones();
    expect(stored).toHaveLength(2);
    const find = (id: string) => stored.find(({ docId }) => docId === id);
    expect(find(synced.id)).toEqual({
      docId: synced.id,
      revision: 4,
      hash,
      purgedAt: expect.any(Number) as number,
    });
    expect(find(local.id)).toMatchObject({ revision: 0, hash: '' });
  });

  it('un guardado sin cambios no recrea el documento', async () => {
    const doc = await seed({ enPapelera: true });
    await purgeDocuments([doc.id], { onlyTrashed: true });
    expect((await save(doc, doc.contenido)).kind).toBe('gone');
    expect(await getAllDocuments()).toEqual([]);
  });

  it('con texto sin guardar hay un conflicto y se puede conservar con otro id', async () => {
    const doc = await seed();
    await purgeDocuments([doc.id], { onlyTrashed: false });
    const before = await tombstones();
    expect((await save(doc, 'sin guardar')).kind).toBe('deleted');
    expect((await getTombstonedIds()).has(doc.id)).toBe(true);
    await createSnapshot(doc.id);

    const { moved: kept } = await keepDeleted(doc.id, [], []);
    if (!kept) throw new Error('No se ha conservado');
    expect(kept.id).not.toBe(doc.id);
    expect(kept).toMatchObject({ contenido: 'sin guardar', enPapelera: false });
    expect(await getDocument(doc.id)).toBeUndefined();
    expect(await getSnapshots(kept.id)).toHaveLength(1);
    // La misma lápida no se modifica ni se duplica.
    expect(await tombstones()).toEqual(before);
  });

  it('aceptar el borrado elimina también lo que quedaba sin guardar', async () => {
    const doc = await seed();
    await purgeDocuments([doc.id], { onlyTrashed: false });
    await save(doc, 'sin guardar');
    await purgeDocuments([doc.id], { onlyTrashed: false });
    expect(await getAllDocuments()).toEqual([]);
    expect(await tombstones()).toHaveLength(1);
  });
});

describe('versiones', () => {
  beforeEach(clearDatabase);

  it('no repite la última y reemplaza varios documentos a la vez', async () => {
    const one = await seed();
    const two = await seed({ contenido: 'dos' });
    expect(await createSnapshot(one.id)).toBe(true);
    expect(await createSnapshot(one.id)).toBe(false);
    const contentHash = await sha256('nuevo');
    const change = { contenido: 'nuevo', contentHash };
    const changed = await replaceContents(
      [
        { ...change, id: one.id, base: one.contentHash },
        { ...change, id: two.id, base: one.contentHash },
      ],
      'before-replace',
    );
    expect(changed).toEqual([one.id]);
    expect(await contentOf(one)).toBe('nuevo');
    expect(await contentOf(two)).toBe('dos');
    expect(await getSnapshots(two.id)).toEqual([]);
  });

  it('retiene por número y antigüedad, y las manuales al final', () => {
    const now = 1000 * DAY;
    const make = (id: string, reason: Snapshot['reason'], days: number): Snapshot => ({
      id,
      docId: 'd',
      contenido: '',
      contentHash: 'sha256:',
      reason,
      creado: now - days * DAY,
    });
    const manual = Array.from({ length: 49 }, (_, n) => make(`m${n}`, 'manual', 200 + n));
    const expired = expiredSnapshots(
      [
        ...manual,
        make('vieja', 'large-change', 91),
        make('ayer', 'large-change', 1),
        make('hoy', 'large-change', 0),
      ],
      now,
    ).map(({ id }) => id);
    expect(expired).toEqual(['vieja', 'ayer']);
  });

  it('nunca pasa del máximo por documento', async () => {
    const doc = await seed();
    let base = doc.contentHash;
    for (let n = 0; n < MAX_SNAPSHOTS + 5; n++) {
      const contentHash = await sha256(String(n));
      const change = { id: doc.id, contenido: String(n), contentHash, base };
      await replaceContents([change], 'before-replace');
      base = contentHash;
    }
    const snapshots = await getSnapshots(doc.id);
    expect(snapshots).toHaveLength(MAX_SNAPSHOTS);
    expect(snapshots[0]?.contenido).toBe(String(MAX_SNAPSHOTS + 3));
  });
});

describe('limpieza', () => {
  beforeEach(clearDatabase);

  it('borra una imagen solo tras 30 días sin que nada la use', async () => {
    const asset = (id: string) =>
      ({ id, nombre: id, mimeType: 'image/png', size: 0, hash: 'sha256:', data: new Blob(), creado: 0 }) satisfies Asset;
    const doc = await seed({ contenido: '![](asset:en-documento)' });
    await write(async (tx) => {
      for (const id of ['en-documento', 'en-version', 'suelta']) {
        await tx.objectStore('assets').add(asset(id));
      }
    });
    const inSnapshot = await seed({ contenido: '![](asset:en-version)' });
    await createSnapshot(inSnapshot.id);
    await save(inSnapshot, '');

    const keys = () => read((tx) => tx.objectStore('assets').getAllKeys());
    const start = Date.now();
    await cleanUp(start);
    await cleanUp(start + (UNUSED_DAYS - 1) * DAY);
    expect(await keys()).toHaveLength(3);
    await cleanUp(start + (UNUSED_DAYS + 1) * DAY);
    expect(await keys()).toEqual(['en-documento', 'en-version']);

    // Vuelve a usarse antes de que se cumpla el plazo: la cuenta empieza de nuevo.
    await save(doc, '');
    await cleanUp(start + 40 * DAY);
    const current = await getDocument(doc.id);
    if (current) await save(current, '![](asset:en-documento)');
    await cleanUp(start + 60 * DAY);
    await cleanUp(start + 75 * DAY);
    expect(await keys()).toContain('en-documento');
  });
});
