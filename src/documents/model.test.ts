import { describe, expect, it } from 'vitest';
import type { DocumentSummary } from '../types';
import { collapse, type DiffLine, diffLines } from './diff';
import { countDocuments, type Filters, filterDocuments } from './filters';
import {
  buildDocument,
  cleanFolder,
  cleanName,
  cleanTags,
  isLargeChange,
  summarize,
  uniqueName,
} from './model';

describe('modelo', () => {
  it('limpia nombres, carpetas y etiquetas', () => {
    expect(cleanName('  a\n\tb  ')).toBe('a b');
    expect(cleanFolder('/ a //b/../ c\\d/')).toBe('a/b/c/d');
    expect(cleanTags(['#uno', ' Uno', 'dos,tres', '', ' # '])).toEqual(['uno', 'dos tres']);
  });

  it('añade un sufijo a los nombres repetidos sin distinguir mayúsculas', () => {
    expect(uniqueName('Nota', ['otra'])).toBe('Nota');
    expect(uniqueName('Nota', ['nota', 'NOTA (2)'])).toBe('Nota (3)');
  });

  it('normaliza los saltos de línea antes de calcular el hash', async () => {
    const windows = await buildDocument({ nombre: 'a', contenido: 'a\r\nb\rc' });
    const unix = await buildDocument({ nombre: 'a', contenido: 'a\nb\nc' });
    expect(windows.contenido).toBe('a\nb\nc');
    expect(windows.contentHash).toBe(unix.contentHash);
    expect(summarize(unix)).not.toHaveProperty('contenido');
  });

  it('reconoce los cambios grandes', () => {
    const text = 'línea\n'.repeat(400);
    expect(isLargeChange(text, `${text}más texto`.repeat(3))).toBe(false);
    expect(isLargeChange(text, `${text.slice(0, 600)}${text.slice(700)}`)).toBe(false);
    expect(isLargeChange(text, '')).toBe(true);
    expect(isLargeChange('x'.repeat(300), 'y')).toBe(true);
    expect(isLargeChange('corto', '')).toBe(false);
  });
});

describe('filtros', () => {
  const doc = (fields: Partial<DocumentSummary>): DocumentSummary => ({
    id: fields.nombre ?? '',
    nombre: '',
    temaId: 'things',
    carpeta: '',
    etiquetas: [],
    favorito: false,
    enPapelera: false,
    contentHash: 'sha256:',
    creado: 0,
    modificado: 0,
    ...fields,
  });
  const docs = [
    doc({ nombre: 'a', carpeta: 'x/y', etiquetas: ['t', 'u'], favorito: true }),
    doc({ nombre: 'b', carpeta: 'x', etiquetas: ['t'] }),
    doc({ nombre: 'c', carpeta: 'xy' }),
    doc({ nombre: 'd', carpeta: 'x', etiquetas: ['t'], enPapelera: true, favorito: true }),
  ];
  const names = (filters: Partial<Filters>) =>
    filterDocuments(docs, { scope: 'all', folder: null, tags: [], ...filters }).map(
      ({ nombre }) => nombre,
    );

  it('combina ámbito, carpeta con subcarpetas y etiquetas', () => {
    expect(names({})).toEqual(['a', 'b', 'c']);
    expect(names({ folder: 'x' })).toEqual(['a', 'b']);
    expect(names({ tags: ['t', 'u'] })).toEqual(['a']);
    expect(names({ scope: 'favorites' })).toEqual(['a']);
    expect(names({ scope: 'trash' })).toEqual(['d']);
  });

  it('cuenta sin incluir la papelera', () => {
    expect(countDocuments(docs)).toEqual({
      all: 3,
      favorites: 1,
      trash: 1,
      folders: [
        ['x', 2],
        ['x/y', 1],
        ['xy', 1],
      ],
      tags: [
        ['t', 2],
        ['u', 1],
      ],
    });
  });
});

describe('diferencias', () => {
  const side = (lines: DiffLine[], skip: DiffLine['kind']) =>
    lines
      .filter(({ kind }) => kind !== skip)
      .map(({ text }) => text)
      .join('\n');
  const edits = (lines: DiffLine[]) => lines.filter(({ kind }) => kind !== 'same').length;

  it('es mínima y reconstruye los dos textos', () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    /** Distancia de referencia, con la tabla clásica de la subsecuencia común. */
    const distance = (a: string[], b: string[]) => {
      let row = Array.from({ length: b.length + 1 }, () => 0);
      for (const x of a) {
        const next = [0];
        b.forEach((y, j) =>
          next.push(x === y ? (row[j] ?? 0) + 1 : Math.max(row[j + 1] ?? 0, next[j] ?? 0)),
        );
        row = next;
      }
      return a.length + b.length - 2 * (row.at(-1) ?? 0);
    };
    for (let round = 0; round < 500; round++) {
      const lines = () => Array.from({ length: 1 + random(12) }, () => 'abc'[random(3)] ?? '');
      const [a, b] = [lines(), lines()];
      const diff = diffLines(a.join('\n'), b.join('\n'));
      expect(side(diff, 'added')).toBe(a.join('\n'));
      expect(side(diff, 'removed')).toBe(b.join('\n'));
      expect(edits(diff)).toBe(distance(a, b));
    }
  });

  it('con textos enormes y distintos sigue siendo correcta', () => {
    const a = Array.from({ length: 3000 }, (_, n) => `a${n}`).join('\n');
    const b = Array.from({ length: 3000 }, (_, n) => `b${n}`).join('\n');
    const diff = diffLines(a, b);
    expect(side(diff, 'added')).toBe(a);
    expect(side(diff, 'removed')).toBe(b);
  });

  it('resume las líneas iguales alejadas de un cambio', () => {
    const before = Array.from({ length: 20 }, (_, n) => String(n));
    const after = before.with(10, 'x');
    const result = collapse(diffLines(before.join('\n'), after.join('\n')), 2);
    expect(result[0]).toBe(8);
    expect(result.at(-1)).toBe(7);
    expect(result).toHaveLength(8);
  });
});
