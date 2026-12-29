import { beforeEach, describe, expect, it, vi } from 'vitest';
import { updateLinks } from '../navigation/renameLinks';
import { getNotice, notify } from '../state/notice';
import { getPreferences, setPreferences } from '../state/preferences';
import { clearDatabase, contentOf, seed } from '../test/database';
import type { DocumentSummary } from '../types';
import { moveDocuments, renameFolder, trashDocuments } from './bulk';
import { clearFilters, filters } from './filters';
import { library, loadLibrary } from './library';
import { getDocument, getSnapshots } from './repository';
import { sortDocuments, treeRows } from './tree';

const settled = async () => {
  await vi.dynamicImportSettled();
  await updateLinks([], [], '');
};
const placeOf = async ({ id }: Pick<DocumentSummary, 'id'>) => {
  const doc = await getDocument(id);
  return doc && `${doc.carpeta}/${doc.nombre}`;
};

beforeEach(async () => {
  await clearDatabase();
  notify('');
  clearFilters();
  setPreferences({ closedFolders: [] });
});

describe('árbol de carpetas', () => {
  const shape = (closed: string[], root: string | null) =>
    treeRows(sortDocuments(library.get().docs, 'name'), closed, root).map((row) =>
      row.kind === 'folder'
        ? `${'-'.repeat(row.depth)}[${row.path}] ${row.docs.length}`
        : `${'-'.repeat(row.depth)}${row.doc.nombre}`,
    );

  it('pone las carpetas delante, cuenta las subcarpetas y oculta lo plegado', async () => {
    await seed({ nombre: 'suelto' });
    await seed({ nombre: 'nota 10', carpeta: 'casa' });
    await seed({ nombre: 'nota 2', carpeta: 'casa' });
    // Sin nada propio: existe porque tiene una subcarpeta.
    await seed({ nombre: 'plan', carpeta: 'Trabajo/2026' });
    await seed({ nombre: 'otra', carpeta: 'casa viejos' });
    await loadLibrary();
    expect(shape([], null)).toEqual([
      '[casa] 2',
      '-nota 2',
      '-nota 10',
      '[casa viejos] 1',
      '-otra',
      '[Trabajo] 1',
      '-[Trabajo/2026] 1',
      '--plan',
      'suelto',
    ]);
    expect(shape(['casa', 'Trabajo'], null)).toEqual([
      '[casa] 2',
      '[casa viejos] 1',
      '-otra',
      '[Trabajo] 1',
      'suelto',
    ]);
  });

  it('al ver una sola carpeta, empieza en ella', async () => {
    await seed({ nombre: 'plan', carpeta: 'Trabajo/2026' });
    await seed({ nombre: 'acta', carpeta: 'Trabajo' });
    await loadLibrary();
    expect(shape([], 'Trabajo')).toEqual(['[Trabajo/2026] 1', '-plan', 'acta']);
  });

  it('ordena por creación, lo último primero', async () => {
    await seed({ nombre: 'vieja', creado: 1, modificado: 9 });
    await seed({ nombre: 'nueva', creado: 2, modificado: 3 });
    await loadLibrary();
    const names = (order: 'created' | 'modified') =>
      sortDocuments(library.get().docs, order).map(({ nombre }) => nombre);
    expect(names('created')).toEqual(['nueva', 'vieja']);
    expect(names('modified')).toEqual(['vieja', 'nueva']);
  });
});

describe('varios documentos a la vez', () => {
  it('los mueve sin repetir nombres ni tocar los que ya estaban', async () => {
    const there = await seed({ nombre: 'Nota', carpeta: 'casa' });
    const one = await seed({ nombre: 'nota', carpeta: 'a' });
    const two = await seed({ nombre: 'Nota', carpeta: 'b' });
    await loadLibrary();
    expect(await moveDocuments([one.id, there.id, two.id], ' casa / ')).toBe(true);
    expect(await placeOf(there)).toBe('casa/Nota');
    const places = [await placeOf(one), await placeOf(two)].map((place) => place?.toLowerCase());
    expect(places.sort()).toEqual(['casa/nota (2)', 'casa/nota (3)']);
    expect(getNotice()).toBe(
      '2 documentos movidos a «casa». 2 han cambiado de nombre porque ya había otros iguales.',
    );
  });

  it('los enlaces siguen llevando a ellos', async () => {
    const one = await seed({ nombre: 'Uno', carpeta: 'a' });
    const two = await seed({ nombre: 'Dos', carpeta: 'a' });
    const source = await seed({ nombre: 'Origen', contenido: '[[a/Uno]] [[a/Dos]] [[Uno]]' });
    await loadLibrary();
    await moveDocuments([one.id, two.id], 'b');
    await settled();
    expect(await contentOf(source)).toBe('[[b/Uno]] [[b/Dos]] [[Uno]]');
    expect(await getSnapshots(source.id)).toHaveLength(1);
  });

  it('los envía a la papelera', async () => {
    const docs = [await seed({ nombre: 'Uno' }), await seed({ nombre: 'Dos' })];
    await loadLibrary();
    expect(await trashDocuments(docs.map(({ id }) => id))).toBe(true);
    for (const { id } of docs) {
      expect(await getDocument(id)).toMatchObject({ enPapelera: true, deletedAt: expect.any(Number) as number });
    }
  });
});

describe('cambiar el nombre de una carpeta', () => {
  it('arrastra las subcarpetas, la papelera, los enlaces, el filtro y lo plegado', async () => {
    const plan = await seed({ nombre: 'Plan', carpeta: 'curro/2026' });
    const old = await seed({ nombre: 'Vieja', carpeta: 'curro', enPapelera: true });
    const similar = await seed({ nombre: 'Otra', carpeta: 'curro viejo' });
    const source = await seed({ nombre: 'Origen', contenido: '[[curro/2026/Plan|el plan]]' });
    await loadLibrary();
    filters.set({ scope: 'all', folder: 'curro/2026', tags: [] });
    setPreferences({ closedFolders: ['curro', 'curro viejo'] });
    await renameFolder('curro', 'trabajo');
    await settled();
    expect(await placeOf(plan)).toBe('trabajo/2026/Plan');
    expect(await placeOf(old)).toBe('trabajo/Vieja');
    expect(await placeOf(similar)).toBe('curro viejo/Otra');
    expect(await contentOf(source)).toBe('[[trabajo/2026/Plan|el plan]]');
    expect(filters.get().folder).toBe('trabajo/2026');
    expect(getPreferences().closedFolders).toEqual(['trabajo', 'curro viejo']);
  });

  it('se junta con otra que ya existe, y puede entrar en sí misma', async () => {
    const one = await seed({ nombre: 'Nota', carpeta: 'a' });
    const two = await seed({ nombre: 'Nota', carpeta: 'b' });
    await loadLibrary();
    await renameFolder('a', 'b');
    expect([await placeOf(one), await placeOf(two)]).toEqual(['b/Nota (2)', 'b/Nota']);
    await renameFolder('b', 'b/c');
    expect([await placeOf(one), await placeOf(two)]).toEqual(['b/c/Nota (2)', 'b/c/Nota']);
  });
});
