import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type SearchableDocument, searchDocuments, type SearchQuery } from './search';
import { SEARCH_TIMEOUT, SearchClient, type SearchOutcome } from './searchClient';

const doc = (id: string, fields: Partial<SearchableDocument> = {}): SearchableDocument => ({
  id,
  nombre: id,
  contenido: '',
  etiquetas: [],
  favorito: false,
  contentHash: 'sha256:',
  ...fields,
});

const run = (docs: SearchableDocument[], query: Partial<SearchQuery>) =>
  searchDocuments(docs, {
    text: '',
    regex: false,
    matchCase: false,
    favorites: false,
    replacement: null,
    ...query,
  });

describe('búsqueda global', () => {
  it('busca en nombre, contenido y etiquetas, con 30 caracteres alrededor', () => {
    const docs = [
      doc('Árbol'),
      doc('b', { contenido: `${'x'.repeat(50)}árbol${'y'.repeat(50)}` }),
      doc('c', { etiquetas: ['arbolado', 'árboles'] }),
      doc('d'),
    ];
    const results = run(docs, { text: 'ÁRBOL' });
    expect(results.map(({ id, count }) => [id, count])).toEqual([
      ['Árbol', 0],
      ['b', 1],
      ['c', 0],
    ]);
    expect(results[0]?.inName).toBe(true);
    expect(results[1]?.fragments).toEqual([
      {
        before: 'x'.repeat(30),
        match: 'árbol',
        after: 'y'.repeat(30),
        replacement: null,
        from: 50,
        to: 55,
      },
    ]);
    expect(results[2]?.tags).toEqual(['árboles']);
  });

  it('distingue mayúsculas y favoritos si se pide', () => {
    const docs = [doc('a', { contenido: 'Uno uno', favorito: true }), doc('b', { contenido: 'uno' })];
    expect(run(docs, { text: 'uno', matchCase: true, favorites: true })).toMatchObject([
      { id: 'a', count: 1 },
    ]);
  });

  it('trata el texto como literal salvo que sea una expresión regular', () => {
    const docs = [doc('d', { contenido: 'a.b axb (c) $1 a-b a/b' })];
    expect(run(docs, { text: 'a.b' })[0]?.count).toBe(1);
    expect(run(docs, { text: 'a.b', regex: true })[0]?.count).toBe(4);
    for (const text of ['(c)', '$1', 'a-b', 'a/b', '[', '\\']) {
      expect(() => run(docs, { text })).not.toThrow();
    }
    expect(run(docs, { text: '(c)' })[0]?.count).toBe(1);
    expect(() => run(docs, { text: '(', regex: true })).toThrow(SyntaxError);
  });

  it('la vista previa del reemplazo coincide con el resultado', () => {
    const contenido = '2026-12-29 y 2025-01-02';
    const [result] = run([doc('d', { contenido })], {
      text: '(?<a>\\d{4})-(\\d\\d)-(\\d\\d)',
      regex: true,
      replacement: '$3/$2/$<a> $$ $& $9',
    });
    expect(result?.replaced).toBe(
      '29/12/2026 $ 2026-12-29 $9 y 02/01/2025 $ 2025-01-02 $9',
    );
    expect(result?.fragments[0]?.replacement).toBe('29/12/2026 $ 2026-12-29 $9');
  });

  it('en modo literal `$` no tiene un significado especial', () => {
    const [result] = run([doc('d', { contenido: 'a a' })], { text: 'a', replacement: '$&$1' });
    expect(result?.replaced).toBe('$&$1 $&$1');
  });

  it('ignora las coincidencias vacías y cuenta más de las que muestra', () => {
    const docs = [doc('d', { contenido: 'b'.repeat(120) })];
    expect(run(docs, { text: 'a*', regex: true, replacement: 'x' })).toEqual([]);
    const [result] = run(docs, { text: 'b', replacement: 'c' });
    expect(result?.count).toBe(120);
    expect(result?.fragments).toHaveLength(50);
    expect(result?.replaced).toBe('c'.repeat(120));
  });
});

describe('worker de búsqueda', () => {
  const original = globalThis.Worker;
  let workers: { posted: unknown[]; terminated: boolean; reply: (data: unknown) => void }[] = [];

  beforeEach(() => {
    vi.useFakeTimers();
    workers = [];
    globalThis.Worker = class extends EventTarget {
      private readonly state = {
        posted: [] as unknown[],
        terminated: false,
        reply: (data: unknown) => {
          this.dispatchEvent(new MessageEvent('message', { data }));
        },
      };
      constructor() {
        super();
        workers.push(this.state);
      }
      postMessage(message: unknown) {
        this.state.posted.push(message);
      }
      terminate() {
        this.state.terminated = true;
      }
    } as unknown as typeof Worker;
  });

  afterEach(() => {
    vi.useRealTimers();
    globalThis.Worker = original;
  });

  it('cierra el worker si no termina y vuelve a enviar los documentos', () => {
    const outcomes: SearchOutcome[] = [];
    const client = new SearchClient([doc('a')], (outcome) => outcomes.push(outcome));
    const query: SearchQuery = {
      text: '(a+)+$',
      regex: true,
      matchCase: false,
      favorites: false,
      replacement: null,
    };
    client.search(query);
    vi.advanceTimersByTime(SEARCH_TIMEOUT);
    expect(outcomes).toEqual([{ kind: 'timeout' }]);
    expect(workers[0]?.terminated).toBe(true);

    client.search(query);
    expect(workers[1]?.posted[0]).toHaveProperty('docs');
    workers[1]?.reply({ token: 1, results: [] });
    expect(outcomes).toHaveLength(1); // Respuesta de otra petición.
    workers[1]?.reply({ token: 2, results: [] });
    expect(outcomes.at(-1)).toEqual({ kind: 'results', results: [] });
    client.search(query);
    expect(workers[1]?.posted[1]).not.toHaveProperty('docs');
    client.dispose();
  });
});
