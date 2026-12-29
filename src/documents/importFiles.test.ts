import { beforeEach, describe, expect, it } from 'vitest';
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
      skipped: [{ name: 'foto.png', reason: 'type' }],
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
