import { beforeEach, describe, expect, it, vi } from 'vitest';
import { moveDocument, renameDocument, trashDocument } from '../documents/actions';
import { loadLibrary, library } from '../documents/library';
import { getDocument, getSnapshots } from '../documents/repository';
import { openDocument } from '../documents/session';
import { getDraftText, isDraftDirty, setDraftText } from '../state/draft';
import { getNotice, notify } from '../state/notice';
import { clearDatabase, contentOf, seed } from '../test/database';
import { updateLinks } from './renameLinks';

/** Los cambios de enlaces van en segundo plano, en orden: el último espera a los anteriores. */
const settled = async () => {
  await vi.dynamicImportSettled();
  await updateLinks([], [], '');
};

describe('enlaces al cambiar el nombre o la carpeta', () => {
  beforeEach(async () => {
    await clearDatabase();
    notify('');
  });

  it('siguen llevando al documento y conservan su texto', async () => {
    const plan = await seed({ nombre: 'Plan', contenido: 'Ver [[plan]] y [[Otro]]' });
    const contenido = [
      '[[Plan]], [[ plan |el plan]] y [[Otro]]',
      '',
      '`[[Plan]]` y [[Plan]]^[nota con [[Plan|x]]]',
      '',
      '| a | b |',
      '| --- | --- |',
      '| `[[Plan]]` | [[Plan\\|tabla]] |',
      '',
      '```',
      '[[Plan]]',
      '```',
      '',
      '[[Plan]](https://example.com)',
    ].join('\n');
    const source = await seed({ nombre: 'Origen', contenido });
    const other = await seed({ nombre: 'Otro', contenido: 'nada' });
    await loadLibrary();
    await renameDocument(plan.id, 'Proyecto');
    await settled();

    expect(await contentOf(source)).toBe(
      [
        '[[Proyecto]], [[Proyecto|el plan]] y [[Otro]]',
        '',
        '`[[Plan]]` y [[Proyecto]]^[nota con [[Proyecto|x]]]',
        '',
        '| a | b |',
        '| --- | --- |',
        '| `[[Plan]]` | [[Proyecto\\|tabla]] |',
        '',
        '```',
        '[[Plan]]',
        '```',
        '',
        '[[Plan]](https://example.com)',
      ].join('\n'),
    );
    expect(await contentOf(plan)).toBe('Ver [[Proyecto]] y [[Otro]]');
    expect(await contentOf(other)).toBe('nada');
    expect(getNotice()).toBe('Se han actualizado los enlaces de 2 documentos.');
    const [version] = await getSnapshots(source.id);
    expect(version).toMatchObject({ contenido, reason: 'before-rename' });
    expect((await getDocument(source.id))?.modificado).toBe(source.modificado);
    expect(await getSnapshots(other.id)).toEqual([]);
  });

  it('se mantiene la carpeta escrita y se añade si hace falta', async () => {
    const home = await seed({ nombre: 'Plan', carpeta: 'casa', contenido: '' });
    await seed({ nombre: 'Plan', carpeta: 'trabajo', contenido: '' });
    const source = await seed({
      nombre: 'Origen',
      carpeta: 'casa',
      contenido: '[[Plan]] [[casa/Plan]] [[trabajo/Plan]]',
    });
    await loadLibrary();
    await moveDocument(home.id, 'viajes');
    await settled();
    // Sin carpeta ya no llevaría a ella: el otro `Plan` está antes.
    expect(await contentOf(source)).toBe('[[viajes/Plan]] [[viajes/Plan]] [[trabajo/Plan]]');

    // El documento que enlaza también puede cambiar de carpeta.
    await seed({ nombre: 'Nota', carpeta: 'casa', contenido: '' });
    await seed({ nombre: 'Nota', carpeta: 'trabajo', contenido: '' });
    const linking = await seed({ nombre: 'Mueve', carpeta: 'casa', contenido: '[[Nota]]' });
    await loadLibrary();
    await moveDocument(linking.id, 'trabajo');
    await settled();
    expect(await contentOf(linking)).toBe('[[casa/Nota]]');
  });

  it('dos cambios seguidos dejan el último nombre, y el texto sin guardar no se pierde', async () => {
    const plan = await seed({ nombre: 'Plan', contenido: '' });
    const source = await seed({ nombre: 'Origen', contenido: '[[Plan]]' });
    await loadLibrary();
    await openDocument(source.id);
    setDraftText('Nuevo: [[Plan]]');
    await renameDocument(plan.id, 'Dos');
    await renameDocument(plan.id, 'Tres');
    await settled();
    expect(await contentOf(source)).toBe('Nuevo: [[Tres]]');
    expect(getDraftText()).toBe('Nuevo: [[Tres]]');
    expect(isDraftDirty()).toBe(false);
    expect(library.get().docs).toHaveLength(2);
  });

  it('avisa si el nombre no se puede escribir en un enlace', async () => {
    const plan = await seed({ nombre: 'Plan', contenido: '' });
    const source = await seed({ nombre: 'Origen', contenido: '[[Plan]]' });
    await loadLibrary();
    await renameDocument(plan.id, 'Plan [2026]');
    await settled();
    expect(await contentOf(source)).toBe('[[Plan]]');
    expect(getNotice()).toMatch(/^1 enlace se queda sin destino/);
  });

  it('no toca nada si el enlace sigue valiendo o el documento está en la papelera', async () => {
    const plan = await seed({ nombre: 'Plan', contenido: '' });
    const source = await seed({ nombre: 'Origen', contenido: '[[Plan]]' });
    await loadLibrary();
    await renameDocument(plan.id, 'PLAN');
    await moveDocument(plan.id, 'casa');
    await trashDocument(plan.id);
    await renameDocument(plan.id, 'Otro');
    await settled();
    expect(await contentOf(source)).toBe('[[Plan]]');
    expect(getNotice()).toBe('');
  });
});
