import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as assets from '../storage/assets';
import { openDatabase } from '../storage/database';
import { markdownZip } from '../export/markdownZip';
import { createZip } from '../storage/zip';
import { clearDatabase, seed } from '../test/database';
import { decodeText, fromDrop, fromPicker, importMarkdown, MAX_IMPORT_BYTES } from './importFiles';
import { library, loadLibrary } from './library';
import { getAllDocuments } from './repository';
import { session } from './session';

const file = (name: string, content: BlobPart = 'texto', path = '') => {
  const created = new File([content], name, { lastModified: 1000 });
  Object.defineProperty(created, 'webkitRelativePath', { value: path });
  // jsdom no implementa arrayBuffer en todas sus versiones.
  return created;
};

const stored = async () =>
  (await getAllDocuments()).map(({ carpeta, nombre }) => `${carpeta}/${nombre}`).sort();

describe('importación de archivos', () => {
  beforeEach(async () => {
    await clearDatabase();
    await loadLibrary();
  });

  it('conserva las carpetas y no sobrescribe los nombres repetidos', async () => {
    const existing = await seed({ nombre: 'nota', carpeta: 'proyecto' });
    await loadLibrary();
    const report = await importMarkdown(
      fromPicker([
        file('nota.md', 'nueva', 'proyecto/nota.md'),
        file('NOTA.markdown', 'otra', 'proyecto/NOTA.markdown'),
        file('nota.md', 'honda', 'proyecto/sub/nota.md'),
        file('foto.png', '', 'proyecto/foto.png'),
      ]),
      '',
    );
    expect(report).toEqual({
      imported: 3,
      renamed: [
        ['nota', 'nota (2)'],
        ['NOTA', 'NOTA (3)'],
      ],
      skipped: [{ name: 'foto.png', reason: 'unused' }],
    });
    expect(await stored()).toEqual([
      'proyecto/NOTA (3)',
      'proyecto/nota',
      'proyecto/nota (2)',
      'proyecto/sub/nota',
    ]);
    expect((await getAllDocuments()).find(({ id }) => id === existing.id)?.contenido).toBe('texto');
    expect(session.get().doc?.nombre).toBe('nota (2)');
    expect(library.get().docs).toHaveLength(4);
  });

  it('una imagen que no se puede guardar no impide importar los documentos', async () => {
    vi.spyOn(assets, 'saveAsset').mockRejectedValueOnce(new DOMException('', 'QuotaExceededError'));
    const report = await importMarkdown(
      fromPicker([file('con.md', '![](foto.png)'), file('sin.md', 'texto'), file('foto.png', 'x')]),
      '',
    );
    expect(report).toEqual({
      imported: 2,
      renamed: [],
      skipped: [{ name: 'foto.png', reason: 'image' }],
    });
    expect((await getAllDocuments()).map(({ contenido }) => contenido).sort()).toEqual([
      '![](foto.png)',
      'texto',
    ]);
  });

  it('trae las imágenes que usan los documentos, una sola vez cada una', async () => {
    const report = await importMarkdown(
      fromPicker([
        file('a.md', '![x](img/mi%20foto.png) ![[mi foto.png]] ![no](img/dibujo.svg)', 'n/a.md'),
        file('b.md', '![x](../img/mi%20foto.png)', 'n/sub/b.md'),
        file('mi foto.png', 'bytes', 'n/img/mi foto.png'),
        file('dibujo.svg', '<svg/>', 'n/img/dibujo.svg'),
      ]),
      '',
    );
    expect(report?.skipped).toEqual([{ name: 'dibujo.svg', reason: 'image' }]);
    const assets = await (await openDatabase()).getAll('assets');
    expect(assets.map(({ nombre, mimeType }) => [nombre, mimeType])).toEqual([
      ['mi foto.png', 'image/png'],
    ]);
    const url = `asset:${assets[0]?.id ?? ''}`;
    expect((await getAllDocuments()).map(({ contenido }) => contenido).sort()).toEqual([
      `![x](${url})`,
      `![x](${url}) ![mi foto](${url}) ![no](img/dibujo.svg)`,
    ]);
  });

  it('abre un .zip con sus carpetas y sus imágenes', async () => {
    const zip = await createZip([
      { name: 'uno/dos/A.md', modified: 0, content: '![x](../../assets/f%28o%29.jpg)' },
      { name: 'assets/f(o).jpg', modified: 0, content: new Blob(['bytes']) },
      { name: 'datos.csv', modified: 0, content: 'a' },
      { name: '__MACOSX/uno/._A.md', modified: 0, content: 'a' },
    ]);
    const report = await importMarkdown(fromPicker([file('todo.zip', zip)]), '');
    expect(report).toEqual({
      imported: 1,
      renamed: [],
      skipped: [{ name: 'datos.csv', reason: 'type' }],
    });
    expect(await stored()).toEqual(['uno/dos/A']);
    const [asset] = await (await openDatabase()).getAll('assets');
    expect(asset).toMatchObject({ nombre: 'f(o).jpg', mimeType: 'image/jpeg', size: 5 });
    expect((await getAllDocuments())[0]?.contenido).toBe(`![x](asset:${asset?.id ?? ''})`);
    const broken = await importMarkdown(fromPicker([file('roto.zip', 'no')]), '');
    expect(broken?.skipped).toEqual([{ name: 'roto.zip', reason: 'read' }]);
  });

  it('recupera las etiquetas y los favoritos de un .zip con todo', async () => {
    const { file: zip } = await markdownZip([
      { nombre: 'A', carpeta: 'x', contenido: 'texto', modificado: 0, etiquetas: ['uno'], favorito: true },
    ]);
    await importMarkdown(fromPicker([file('todo.zip', zip)]), '');
    expect((await getAllDocuments())[0]).toMatchObject({
      nombre: 'A',
      carpeta: 'x',
      etiquetas: ['uno'],
      favorito: true,
      contenido: '---\ntags: [uno]\nfavorite: true\n---\n\ntexto',
    });
  });

  it('entra en la carpeta que se está viendo y rechaza archivos enormes', async () => {
    const huge = file('gigante.md');
    Object.defineProperty(huge, 'size', { value: MAX_IMPORT_BYTES + 1 });
    const report = await importMarkdown(fromPicker([file('a.md'), huge]), 'x/y');
    expect(report?.skipped).toEqual([{ name: 'gigante.md', reason: 'size' }]);
    expect(await stored()).toEqual(['x/y/a']);
  });

  it('recorre las carpetas soltadas por partes', async () => {
    const entry = (name: string) => ({
      isFile: true,
      isDirectory: false,
      name,
      file: (resolve: (file: File) => void) => {
        resolve(file(name));
      },
    });
    const batches = [[entry('a.md')], [entry('b.md')], []];
    const directory = {
      isFile: false,
      isDirectory: true,
      name: 'notas',
      createReader: () => ({
        readEntries: (resolve: (entries: unknown[]) => void) => {
          resolve(batches.shift() ?? []);
        },
      }),
    };
    const entries = await fromDrop([directory, entry('c.md')] as unknown as FileSystemEntry[]);
    expect(entries.map(({ file: { name }, folder }) => `${folder}/${name}`)).toEqual([
      'notas/a.md',
      'notas/b.md',
      '/c.md',
    ]);
  });

  it.each([
    ['UTF-8 con marca', [0xef, 0xbb, 0xbf, 0xc3, 0xb1], 'ñ'],
    ['UTF-16', [0xff, 0xfe, 0xf1, 0x00], 'ñ'],
    ['Windows-1252', [0xf1, 0x61], 'ña'],
  ])('lee %s', (_name, bytes, expected) => {
    expect(decodeText(new Uint8Array(bytes).buffer)).toBe(expected);
  });
});
