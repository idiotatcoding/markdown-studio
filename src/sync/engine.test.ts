import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDevice, type Device, FakeDrive } from '../test/devices';

const YEAR = 365 * 24 * 60 * 60 * 1000;

let drive: FakeDrive;
let a: Device;
let b: Device;

beforeEach(async () => {
  drive = new FakeDrive();
  a = await createDevice(drive);
  b = await createDevice(drive);
});

afterEach(() => {
  vi.useRealTimers();
});

/** Un documento con el mismo contenido en los dos dispositivos y en Drive. */
async function shared(contenido = 'texto', fields = {}) {
  const id = await a.create(contenido, fields);
  await a.sync();
  await b.sync();
  return id;
}

describe('sincronización', () => {
  it('lleva el documento y sus datos a otro dispositivo', async () => {
    const id = await shared('# Hola', {
      nombre: 'Diario',
      carpeta: 'casa/notas',
      etiquetas: ['uno', 'dos'],
      favorito: true,
      temaId: 'nord',
    });
    expect(drive.names()).toEqual([`${id}.md`]);
    expect(drive.document(id)).toMatchObject({ content: '# Hola', meta: { revision: 1 } });
    const [first, second] = [await a.get(id), await b.get(id)];
    expect(second).toEqual(first);
    expect(second).toMatchObject({ nombre: 'Diario', baseRevision: 1, baseHash: first.contentHash });
    expect(await a.pending()).toEqual([]);
    expect(await b.pending()).toEqual([]);
  });

  it('sin cambios no vuelve a subir ni a descargar nada', async () => {
    await shared();
    drive.log = [];
    await a.sync();
    await b.sync();
    expect(drive.log).toEqual(['list', 'list']);
  });

  it('cada subida incrementa la revisión en 1 y guarda la versión anterior al recibirla', async () => {
    const id = await shared();
    await a.edit(id, 'texto nuevo');
    await a.sync();
    expect(drive.document(id)?.meta.revision).toBe(2);
    await b.sync();
    expect(await b.get(id)).toMatchObject({ contenido: 'texto nuevo', baseRevision: 2 });
    expect(await b.getSnapshots(id)).toMatchObject([{ contenido: 'texto', reason: 'before-sync' }]);
  });

  it('une los datos cambiados en un lado con el texto cambiado en el otro', async () => {
    const id = await shared();
    await a.patchDocument(id, { etiquetas: ['a'], nombre: 'Otro nombre' });
    await b.edit(id, 'texto de b');
    await b.patchDocument(id, { favorito: true });
    await a.sync();
    await b.sync();
    await a.sync();
    const expected = {
      contenido: 'texto de b',
      nombre: 'Otro nombre',
      etiquetas: ['a'],
      favorito: true,
    };
    expect(await a.get(id)).toMatchObject(expected);
    expect(await b.get(id)).toMatchObject(expected);
    expect(await a.conflicts()).toEqual([]);
  });

  it('la papelera se sincroniza y se puede deshacer', async () => {
    const id = await shared();
    await a.patchDocument(id, { enPapelera: true });
    await a.sync();
    await b.sync();
    const { deletedAt } = await a.get(id);
    expect(await b.get(id)).toMatchObject({ enPapelera: true, deletedAt });
    await b.patchDocument(id, { enPapelera: false });
    await b.sync();
    await a.sync();
    expect(await a.get(id)).toMatchObject({ enPapelera: false });
    expect(await a.get(id)).not.toHaveProperty('deletedAt');
  });

  it('editarlo en un dispositivo gana a enviarlo a la papelera en otro', async () => {
    const id = await shared();
    await a.patchDocument(id, { enPapelera: true });
    await b.edit(id, 'sigo con él');
    await a.sync();
    await b.sync();
    await a.sync();
    for (const device of [a, b]) {
      expect(await device.get(id)).toMatchObject({ enPapelera: false, contenido: 'sigo con él' });
    }
  });

  it('no sustituye el texto en el que se está escribiendo', async () => {
    const id = await shared();
    await a.edit(id, 'nuevo');
    await a.sync();
    await b.sync({ busy: [id] });
    expect((await b.get(id)).contenido).toBe('texto');
    await b.sync();
    expect((await b.get(id)).contenido).toBe('nuevo');
  });

  it('un cambio hecho durante la subida se sube después', async () => {
    const id = await shared();
    await a.edit(id, 'uno');
    drive.before = async (operation) => {
      if (operation !== 'update') return;
      drive.before = () => undefined;
      await a.edit(id, 'dos');
    };
    await a.sync();
    expect(await a.pending()).toEqual([`pending:doc:${id}`]);
    expect(await a.get(id)).toMatchObject({ contenido: 'dos', baseRevision: 2 });
    await a.sync();
    expect(drive.document(id)).toMatchObject({ content: 'dos', meta: { revision: 3 } });
    expect(await a.pending()).toEqual([]);
  });

  it('si la respuesta de una subida se pierde, no la toma por un cambio ajeno', async () => {
    const id = await shared();
    await a.edit(id, 'uno');
    const { update } = drive.remote;
    drive.remote.update = async (...args) => {
      await update(...args);
      throw new Error('sin respuesta');
    };
    expect((await a.sync()).failed).toBe(1);
    drive.remote.update = update;
    await a.edit(id, 'dos');
    await a.sync();
    expect(await a.conflicts()).toEqual([]);
    expect(drive.document(id)).toMatchObject({ content: 'dos', meta: { revision: 3 } });
  });

  it('un documento que falla no impide sincronizar los demás', async () => {
    const one = await a.create('uno');
    const two = await a.create('dos');
    drive.before = (operation, name) => {
      if (operation === 'create' && name === `${one}.md`) throw new Error('fallo');
    };
    expect((await a.sync()).failed).toBe(1);
    expect(drive.names()).toEqual([`${two}.md`]);
  });

  it('la bienvenida sin tocar no se sube', async () => {
    const { welcomeEs } = await import('../documents/welcomeEs');
    const { buildDocument } = await import('../documents/model');
    await a.createInitialDocument(await buildDocument({ nombre: welcomeEs.nombre, contenido: welcomeEs.contenido('Ctrl+K') }));
    await a.sync();
    expect(drive.names()).toEqual([]);
  });

  it('al cambiar de carpeta se olvida la base y lo que coincide se vincula sin preguntar', async () => {
    const id = await shared();
    await a.relink('otra');
    await a.relink('la misma');
    expect(await a.get(id)).not.toHaveProperty('baseRevision');
    await a.sync();
    expect(await a.get(id)).toMatchObject({ baseRevision: 1 });
    expect(await a.conflicts()).toEqual([]);
    expect(drive.log.filter((entry) => entry.startsWith('update'))).toEqual([]);
  });

  it('entiende un texto editado desde Drive y metadatos estropeados', async () => {
    const id = await shared();
    const file = drive.document(id);
    if (!file) throw new Error('No está');
    await drive.write(file.id, 'nota de la persona', 'texto');
    await a.sync();
    expect(drive.document(id)?.meta).toMatchObject({ nombre: 'Nota', revision: 2 });

    await drive.write(file.id, drive.document(id)?.description ?? '', 'editado\r\nen Drive');
    await a.sync();
    expect(await a.conflicts()).toMatchObject([{ kind: 'version', contenido: 'editado\nen Drive' }]);
    await a.resolve(id, 'keep-remote');
    await a.sync();
    expect(await a.conflicts()).toEqual([]);
    expect(drive.document(id)?.content).toBe('editado\nen Drive');
  });

  it('dos archivos del mismo documento acaban en uno sin perder ningún texto', async () => {
    const id = await shared();
    const file = drive.document(id);
    await drive.add(`${id}.md`, file?.description.replace(/sha256:\w+/, `sha256:${'0'.repeat(64)}`) ?? '', 'otro');
    await a.sync();
    await b.sync();
    expect(await a.texts()).toEqual(['otro', 'texto']);
    expect(await b.texts()).toEqual(['otro', 'texto']);
    expect(drive.names()).toHaveLength(2);
  });
});

describe('conflicto entre dos versiones', () => {
  async function conflict() {
    const id = await shared();
    await a.edit(id, 'de a');
    await b.edit(id, 'de b');
    await a.sync();
    await b.sync();
    return id;
  }

  it('conserva los dos textos y no sube nada hasta que se elija', async () => {
    const id = await conflict();
    expect(await b.conflicts()).toMatchObject([{ kind: 'version', docId: id, contenido: 'de a' }]);
    expect((await b.get(id)).contenido).toBe('de b');
    expect(drive.document(id)?.content).toBe('de a');
    const other = await b.create('otro');
    drive.log = [];
    await b.sync();
    expect(drive.log).toContain(`create ${other}.md`);
    expect(drive.log.some((entry) => entry.startsWith('update'))).toBe(false);
    // Lo que no ha cambiado no se vuelve a descargar.
    expect(drive.log.some((entry) => entry.startsWith('download'))).toBe(false);
  });

  it.each([
    ['keep-local', ['de b'], 'de b'],
    ['keep-remote', ['de a'], 'de a'],
    ['duplicate', ['de a', 'de b'], 'de a'],
  ] as const)('%s', async (resolution, texts, current) => {
    const id = await conflict();
    await b.resolve(id, resolution);
    await b.sync();
    await a.sync();
    expect(await b.conflicts()).toEqual([]);
    expect(await a.texts()).toEqual(texts);
    expect(await b.texts()).toEqual(texts);
    expect(drive.document(id)?.content).toBe(current);
    const history = (await b.getSnapshots(id)).map(({ contenido }) => contenido);
    expect(history).toContain('de b');
  });

  it('si los dos escribieron lo mismo no hay conflicto', async () => {
    const id = await shared();
    await a.edit(id, 'igual');
    await b.edit(id, 'igual');
    await a.sync();
    await b.sync();
    expect(await b.conflicts()).toEqual([]);
    expect(await b.get(id)).toMatchObject({ baseRevision: 2 });
  });

  it('sin base y con otro texto en Drive, pregunta', async () => {
    const id = await shared();
    await a.relink('otra');
    await b.edit(id, 'de b');
    await b.sync();
    await a.sync();
    expect(await a.conflicts()).toMatchObject([{ kind: 'version', docId: id }]);
  });

  it('dos subidas a la vez con la misma revisión no se pisan en silencio', async () => {
    const id = await shared();
    await a.edit(id, 'de a');
    await b.edit(id, 'de b');
    const { update } = drive.remote;
    // B escribe entre la comprobación de A y su escritura.
    drive.remote.update = async (...args) => {
      drive.remote.update = update;
      await b.sync();
      return update(...args);
    };
    await a.sync();
    await b.sync();
    expect(await b.conflicts()).toMatchObject([{ kind: 'version', contenido: 'de a' }]);
    expect((await b.get(id)).contenido).toBe('de b');
  });
});

describe('borrado definitivo entre dispositivos', () => {
  it('llega a un dispositivo sin cambios que vuelve tras un año sin conexión', async () => {
    const id = await shared();
    await b.createSnapshot(id);
    await a.edit(id, 'última versión');
    await a.sync();
    await a.purge(id);
    await a.sync();
    expect(drive.names()).toEqual([`${id}.deleted`]);

    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + YEAR });
    expect((await b.sync()).removed).toEqual(['Nota']);
    expect(await b.getAllDocuments()).toEqual([]);
    expect(await b.getSnapshots(id)).toEqual([]);
    expect(await b.tombstones()).toEqual(await a.tombstones());
    expect(drive.names()).toEqual([`${id}.deleted`]);
  });

  it('los cambios de favorito, etiquetas, carpeta, tema o papelera no lo impiden', async () => {
    const id = await shared();
    await b.patchDocument(id, {
      favorito: true,
      etiquetas: ['x'],
      carpeta: 'c',
      temaId: 'nord',
      enPapelera: true,
    });
    await a.purge(id);
    await a.sync();
    await b.sync();
    expect(await b.getAllDocuments()).toEqual([]);
  });

  it.each([
    ['texto', async (id: string) => { await b.edit(id, 'mío'); }],
    ['nombre', async (id: string) => { await b.patchDocument(id, { nombre: 'Mío' }); }],
  ])('con %s sin sincronizar hay conflicto y no se elimina nada', async (_, change) => {
    const id = await shared();
    await change(id);
    await a.purge(id);
    await a.sync();
    drive.log = [];
    const other = await b.create('otro');
    await b.sync();
    expect((await b.getTombstonedIds()).has(id)).toBe(true);
    await b.get(id);
    // No se sube, pero el resto sí.
    expect(drive.names()).toEqual([`${id}.deleted`, `${other}.md`].sort());
    await b.sync();
    await b.get(id);
  });

  it('con una restauración de la papelera sin sincronizar hay conflicto', async () => {
    const id = await shared();
    await a.patchDocument(id, { enPapelera: true });
    await a.sync();
    await b.sync();
    await b.patchDocument(id, { enPapelera: false });
    await a.purge(id);
    await a.sync();
    await b.sync();
    expect(await b.get(id)).toMatchObject({ enPapelera: false });
  });

  it('una edición subida antes de conocer la lápida no se descarga ni se retira', async () => {
    const id = await shared();
    await b.edit(id, 'edición de b');
    await b.sync();
    await a.purge(id); // Sin haber recibido la edición.
    drive.log = [];
    await a.sync();
    expect(drive.log.filter((entry) => /^(download|trash)/.test(entry))).toEqual([]);
    expect(drive.names()).toEqual([`${id}.deleted`, `${id}.md`]);
    expect(await a.conflicts()).toMatchObject([
      { kind: 'deletion', remotes: [{ meta: { revision: 2 } }] },
    ]);
    // En B la versión no está cubierta: sigue disponible y también pregunta.
    await b.sync();
    expect((await b.get(id)).contenido).toBe('edición de b');
    expect((await b.conflicts()).map(({ kind }) => kind)).toEqual(['deletion']);
  });

  it('conservar crea un documento nuevo y la pregunta no se repite', async () => {
    const id = await shared();
    await b.createSnapshot(id);
    await b.edit(id, 'mío');
    await a.purge(id);
    await a.sync();
    await b.sync();
    const { moved } = await b.keep(id);
    expect(moved).toMatchObject({ contenido: 'mío', enPapelera: false });
    expect(moved).not.toHaveProperty('baseRevision');
    const kept = moved?.id ?? '';
    expect(await b.getSnapshots(kept)).toHaveLength(1);
    await b.sync();
    await a.sync();
    expect(drive.names()).toEqual([`${id}.deleted`, `${kept}.md`].sort());
    expect(await a.texts()).toEqual(['mío']);
    expect(await b.conflicts()).toEqual([]);
    expect(await b.getDocument(id)).toBeUndefined();
  });

  it('conservar guarda también la versión de Drive si es distinta', async () => {
    const id = await shared();
    await b.edit(id, 'edición de b');
    await b.sync();
    await a.edit(id, 'sin subir');
    // Un tercer dispositivo borra la versión inicial.
    const c = await createDevice(drive);
    await c.sync();
    await b.edit(id, 'otra de b');
    await c.purge(id);
    await b.sync();
    await c.sync();
    await a.sync();
    expect(await a.conflicts()).toMatchObject([{ kind: 'deletion' }]);

    // Las lápidas nuevas no se publican hasta que Drive tenga los dos documentos.
    const before = drive.names();
    const { moved, added } = await a.keep(id);
    expect(moved?.contenido).toBe('sin subir');
    expect(added.map(({ contenido }) => contenido)).toEqual(['otra de b']);
    drive.before = (operation, name) => {
      if (operation === 'create' && name.endsWith('.md')) throw new Error('sin conexión');
    };
    await a.sync();
    expect(drive.names()).toEqual(before);
    drive.before = () => undefined;
    await a.sync();
    expect(drive.names().filter((name) => name.endsWith('.md'))).toHaveLength(2);
    expect(drive.document(id)).toBeUndefined();
    // Otro dispositivo sin copia local: el conflicto ya resuelto se retira.
    await c.sync();
    expect(await c.conflicts()).toEqual([]);
    expect(await c.texts()).toEqual(['otra de b', 'sin subir']);
  });

  it('aceptar el borrado elimina las dos versiones, y una edición posterior vuelve a preguntar', async () => {
    const id = await shared();
    await b.edit(id, 'edición de b');
    await b.sync();
    await a.purge(id);
    await a.sync();
    await a.accept(id);
    // B sube otra antes de saberlo.
    await b.edit(id, 'una más');
    const file = drive.document(id);
    const later = JSON.stringify({ ...file?.meta, revision: 3, contentHash: `sha256:${'1'.repeat(64)}` });
    await drive.write(file?.id ?? '', later, 'una más');
    await a.sync();
    expect(await a.conflicts()).toMatchObject([
      { kind: 'deletion', remotes: [{ meta: { revision: 3 } }] },
    ]);
    await a.accept(id);
    await a.sync();
    expect(await a.conflicts()).toEqual([]);
    expect(drive.document(id)).toBeUndefined();
  });

  it('si dos dispositivos conservan, quedan dos documentos', async () => {
    const id = await shared();
    const c = await createDevice(drive);
    await c.sync();
    await b.edit(id, 'de b');
    await c.edit(id, 'de c');
    await a.purge(id);
    await a.sync();
    await b.sync();
    await c.sync();
    await b.keep(id);
    await c.keep(id);
    for (const device of [b, c, b, a]) await device.sync();
    for (const device of [a, b, c]) expect(await device.texts()).toEqual(['de b', 'de c']);
  });

  it('borrado sin conexión: la lápida se publica al volver', async () => {
    const id = await shared();
    await a.purge(id);
    expect(await a.tombstones()).toHaveLength(1);
    expect(drive.names()).toEqual([`${id}.md`]);
    await a.sync();
    expect(drive.log.slice(-3)).toEqual([`create ${id}.deleted`, `get ${id}.md`, `trash ${id}.md`]);
    expect(await a.conflicts()).toEqual([]);
  });

  it('borrado con ediciones sin subir: cubre la versión que hay en Drive', async () => {
    const id = await shared();
    await a.edit(id, 'sin subir');
    await a.purge(id);
    await a.sync();
    await b.sync();
    expect(drive.names()).toEqual([`${id}.deleted`]);
    expect(await b.getAllDocuments()).toEqual([]);
  });

  it('borrarlo mientras se sube cubre también esa subida', async () => {
    const id = await shared();
    await a.edit(id, 'subiendo');
    drive.before = async (operation) => {
      if (operation !== 'update') return;
      drive.before = () => undefined;
      await a.purge(id);
    };
    await a.sync();
    await a.sync();
    expect(await a.conflicts()).toEqual([]);
    expect(drive.names().filter((name) => name.endsWith('.md'))).toEqual([]);
  });

  it('un corte entre publicar la lápida y retirar el archivo se completa después', async () => {
    const id = await shared();
    await a.purge(id);
    drive.before = (operation) => {
      if (operation === 'trash') throw new Error('corte');
    };
    await expect(a.sync()).rejects.toThrow('corte');
    expect(drive.names()).toEqual([`${id}.deleted`, `${id}.md`]);
    drive.before = () => undefined;
    // Lo termina cualquier dispositivo.
    await b.sync();
    expect(drive.names()).toEqual([`${id}.deleted`]);
    expect(await b.getAllDocuments()).toEqual([]);
  });

  it('con la lista incompleta no se sube ni se elimina nada', async () => {
    const id = await shared();
    await a.purge(id);
    await a.sync();
    await b.create('nuevo');
    const before = drive.names();
    drive.before = (operation) => {
      if (operation === 'list') throw new Error('incompleta');
    };
    await expect(b.sync()).rejects.toThrow('incompleta');
    expect(drive.names()).toEqual(before);
    expect(await b.getAllDocuments()).toHaveLength(2);
    expect(await b.tombstones()).toEqual([]);
  });

  it('un archivo que falta sin lápida se vuelve a subir, tras releer las lápidas', async () => {
    const id = await shared();
    const file = drive.document(id);
    await drive.remote.trash(file?.id ?? '');
    drive.log = [];
    await a.sync();
    expect(drive.log).toEqual(['list', 'list', `create ${id}.md`]);
    expect(drive.document(id)?.meta.revision).toBe(2);
    await b.sync();
    expect(await b.get(id)).toMatchObject({ baseRevision: 2 });
  });

  it('si la lápida llega después de la primera lista, no lo resucita', async () => {
    const id = await shared();
    let lists = 0;
    drive.before = async (operation) => {
      if (operation !== 'list' || ++lists !== 1) return;
      const file = drive.document(id);
      await drive.remote.trash(file?.id ?? '');
    };
    const { list } = drive.remote;
    drive.remote.list = async () => {
      const files = await list();
      if (lists === 1) await a.purge(id).then(() => drive.add(`${id}.deleted`, JSON.stringify({}), ''));
      return files;
    };
    await b.sync();
    // Una lápida ilegible no cubre nada: pregunta en vez de borrar o volver a subir.
    expect(drive.names()).toEqual([`${id}.deleted`]);
    await b.get(id);
    expect((await b.getTombstonedIds()).has(id)).toBe(true);
  });

  it('un guardado desde otra pestaña tras el borrado queda en conflicto y no se sube', async () => {
    const id = await shared();
    const open = await a.get(id);
    await a.purge(id);
    const { sha256 } = await import('../storage/hash');
    const result = await a.saveText({
      doc: open,
      text: 'sin guardar',
      hash: await sha256('sin guardar'),
      base: open.contentHash,
      copyName: 'copia',
    });
    expect(result.kind).toBe('deleted');
    await a.sync();
    expect(drive.names()).toEqual([`${id}.deleted`]);
    expect((await a.get(id)).contenido).toBe('sin guardar');
  });

  it('restaurar un backup anterior al borrado lo recupera con otro id', async () => {
    const id = await shared();
    const backup = await a.backup();
    await a.purge(id);
    await a.sync();
    await b.sync();
    expect((await b.restore(backup)).documents).toMatchObject([{ outcome: 'recovered' }]);
    const [recovered] = await b.getAllDocuments();
    expect(recovered).not.toHaveProperty('baseRevision');
    await b.sync();
    await a.sync();
    expect(await a.texts()).toEqual(['texto']);
    expect(drive.names()).toEqual([`${id}.deleted`, `${recovered?.id ?? ''}.md`].sort());
  });
});
