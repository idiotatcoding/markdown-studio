import { beforeEach, describe, expect, it } from 'vitest';
import { patchDocument, replaceContents } from '../documents/repository';
import { summarize } from '../documents/model';
import { loadLibrary, library } from '../documents/library';
import { sha256 } from '../storage/hash';
import { clearDatabase, seed } from '../test/database';
import type { Heading } from '../types';
import { findBacklinks } from './findBacklinks';
import { createResolver, linkTo } from './links';
import { matching } from './matching';
import { nest } from './nest';

const doc = (nombre: string, carpeta = '', enPapelera = false) => ({
  id: `${carpeta}/${nombre}`,
  nombre,
  carpeta,
  enPapelera,
});

describe('destino de los enlaces', () => {
  const docs = [
    doc('Plan', 'casa'),
    doc('Plan', 'trabajo'),
    doc('TCP/IP', 'redes'),
    doc('Ánimo'),
    doc('Vieja', '', true),
  ];
  const resolve = createResolver(docs);

  it('prefiere la carpeta del documento que enlaza', () => {
    expect(resolve('Plan', 'trabajo')?.id).toBe('trabajo/Plan');
    expect(resolve('Plan', 'otra')?.id).toBe('casa/Plan');
    expect(resolve('trabajo/plan', 'casa')?.id).toBe('trabajo/Plan');
  });

  it('no distingue mayúsculas ni la forma de escribir las tildes, y admite barras en el nombre', () => {
    expect(resolve(' ÁNIMO '.normalize('NFD'), '')?.id).toBe('/Ánimo');
    expect(resolve('tcp/ip', '')?.id).toBe('redes/TCP/IP');
  });

  it('no encuentra lo que está en la papelera ni lo que no existe', () => {
    expect(resolve('Vieja', '')).toBeNull();
    expect(resolve('nada', '')).toBeNull();
    expect(resolve('', '')).toBeNull();
  });

  it('al enlazar escribe la carpeta solo si hace falta', () => {
    const [home, work] = docs as [(typeof docs)[0], (typeof docs)[0]];
    expect(linkTo(home, resolve, 'casa')).toBe('Plan');
    expect(linkTo(work, resolve, 'casa')).toBe('trabajo/Plan');
    expect(linkTo(doc('a|b'), resolve, '')).toBeNull();
    expect(linkTo(doc('[x]'), resolve, '')).toBeNull();
  });
});

describe('enlaces entrantes', () => {
  beforeEach(clearDatabase);

  it('salen de los demás documentos y se actualizan al cambiarlos', async () => {
    const target = await seed({ nombre: 'Destino', contenido: '[[Destino]]' });
    const source = await seed({ nombre: 'Origen', contenido: 'Uno\n\nver [[destino|aquí]]\n' });
    await seed({ nombre: 'Código', contenido: '`[[Destino]]`\n\n```\n[[Destino]]\n```' });
    const trashed = await seed({ nombre: 'Vieja', contenido: '[[Destino]]', enPapelera: true });
    await loadLibrary();
    const find = async () => (await findBacklinks(target.id, library.get().docs)).map(
      ({ source: { nombre }, links }) => [nombre, links.map(({ context }) => context)],
    );
    expect(await find()).toEqual([['Origen', ['ver [[destino|aquí]]']]]);

    await patchDocument(trashed.id, { enPapelera: false });
    const contenido = 'sin enlaces';
    await replaceContents(
      [{ id: source.id, contenido, contentHash: await sha256(contenido), base: source.contentHash }],
      'before-replace',
    );
    await loadLibrary();
    expect(await find()).toEqual([['Vieja', ['[[Destino]]']]]);
  });

  it('cuentan según a qué documento llevan cuando hay nombres repetidos', async () => {
    const home = summarize(await seed({ nombre: 'Plan', carpeta: 'casa' }));
    const work = summarize(await seed({ nombre: 'Plan', carpeta: 'trabajo' }));
    const source = summarize(await seed({ nombre: 'X', carpeta: 'trabajo', contenido: '[[Plan]]' }));
    const docs = [home, work, source];
    expect(await findBacklinks(home.id, docs)).toEqual([]);
    expect(await findBacklinks(work.id, docs)).toHaveLength(1);
  });
});

describe('filtro de la paleta', () => {
  const run = () => undefined;
  const options = [
    { label: 'Buscar en todo', run },
    { label: 'Guía rápida', detail: 'docs/ayuda', run },
    { label: 'Todo lo demás', run },
  ];
  const labels = (query: string) => matching(options, query).map(({ label }) => label);

  it('pide todas las palabras, sin tildes, y ordena por cercanía', () => {
    expect(labels('')).toHaveLength(3);
    expect(labels('todo')).toEqual(['Todo lo demás', 'Buscar en todo']);
    expect(labels('GUIA ayuda')).toEqual(['Guía rápida']);
    expect(labels('guia nada')).toEqual([]);
  });
});

describe('árbol del índice', () => {
  it('anida por nivel aunque se salte alguno', () => {
    const heading = (level: number, text: string): Heading => ({ level, text, line: 0, slug: text });
    const names = (entries: ReturnType<typeof nest>): unknown[] =>
      entries.map(({ heading: { text }, children }) => [text, ...names(children)]);
    const headings = [heading(2, 'a'), heading(4, 'b'), heading(3, 'c'), heading(1, 'd'), heading(2, 'e')];
    expect(names(nest(headings))).toEqual([['a', ['b'], ['c']], ['d', ['e']]]);
  });
});
