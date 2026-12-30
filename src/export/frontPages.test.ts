import { afterEach, describe, expect, it, vi } from 'vitest';
import { classroomDictionaries } from '../i18n/classroom';
import { firstTitle, readCover } from './cover';
import { frontPages } from './frontPages';
import { numberPages } from './pageNumbers';
import { PRESETS } from '../themes/presets';

const c = classroomDictionaries.es;
const EMPTY = readCover('', 'es');

function content(html: string): HTMLElement {
  const main = document.createElement('main');
  main.innerHTML = html;
  return main;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('datos de la portada', () => {
  it('salen de las propiedades, en español o en inglés', () => {
    const text = (lines: string) => `---\n${lines}\n---\n\n# Otro título\n`;
    expect(
      readCover(
        text(
          'Título: Uno\nautores: [Ada, Grace]\nasignatura: Física\ncurso: 2\ncentro: IES\nfecha: 2026-12-30',
        ),
        'es',
      ),
    ).toEqual({
      title: 'Uno',
      subtitle: '',
      author: 'Ada, Grace',
      subject: 'Física',
      course: '2',
      institution: 'IES',
      date: '30 de diciembre de 2026',
    });
    expect(readCover(text('author: Ada\ndate: spring'), 'en')).toMatchObject({
      title: 'Otro título',
      author: 'Ada',
      date: 'spring',
    });
  });

  it('sin propiedades, o con un YAML que no se entiende, queda el título', () => {
    expect(readCover('---\na: [\n---\n# Uno', 'es').title).toBe('Uno');
    expect(EMPTY).toEqual(Object.fromEntries(Object.keys(EMPTY).map((field) => [field, ''])));
    expect(firstTitle('```sh\n# no\n```\n\n# Un **título** con [enlace](x) #')).toBe('Un título con enlace');
  });
});

describe('páginas de delante', () => {
  it('la portada lleva solo lo que se ha escrito, y como texto', () => {
    const main = content('<h1 id="a">Mi <em>trabajo</em></h1><p>x</p>');
    const cover = { ...EMPTY, title: 'mi trabajo', author: '<img src=x>' };
    const [page, ...rest] = frontPages(main, { cover, toc: false, numbers: true }, c);
    expect(rest).toEqual([]);
    expect(page?.querySelector('img')).toBeNull();
    expect([...(page?.querySelectorAll('dt') ?? [])].map((term) => term.textContent)).toEqual(['Autoría']);
    // El título ya está en la portada.
    expect(main.innerHTML).toBe('<p>x</p>');
  });

  it('el índice deja fuera el título si es el único', () => {
    const html = '<h1 id="t">T</h1><h2 id="a">A</h2><h3 id="b">B</h3><h4 id="c">C</h4>';
    const toc = (source: string) =>
      frontPages(content(source), { cover: null, toc: true, numbers: true }, c).flatMap((page) =>
        [...page.querySelectorAll('li')].map((item) => [
          item.dataset.level,
          item.querySelector('a')?.getAttribute('href'),
        ]),
      );
    expect(toc(html)).toEqual([
      ['1', '#a'],
      ['2', '#b'],
    ]);
    expect(toc(`${html}<h1 id="u">U</h1>`).map(([level]) => level)).toEqual(['1', '2', '3', '1']);
    expect(toc('<h1 id="t">T</h1><p>x</p>')).toEqual([]);
  });

  it('cada apartado lleva su página, contando las de delante', () => {
    const theme = PRESETS[0];
    if (!theme) throw new Error('Faltan los temas');
    const main = content('<h2 id="a">A</h2><p id="larga">x</p><h2 id="b">B</h2><p>y</p>');
    const cover = { ...EMPTY, title: 'T' };
    const root = document.createElement('div');
    root.append(...frontPages(main, { cover, toc: true, numbers: true }, c), main);
    document.body.append(root);
    // Cada columna de 100 px es una página: el párrafo largo ocupa dos.
    const at = (page: number) => new DOMRect(page * 100 - 4, 0, 60, 10);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100));
    vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (this: Element) {
      const pages = { larga: [0, 1], b: [2] }[this.id] ?? (this.textContent === 'y' ? [2] : [0]);
      return pages.map(at) as unknown as DOMRectList;
    });
    numberPages(root, theme);
    expect([...root.querySelectorAll('.md-toc-page')].map((number) => number.textContent)).toEqual(['3', '5']);
    // Lo que empieza una página no se puede mover a otra al imprimir.
    expect([...main.children].map((block) => (block as HTMLElement).style.breakBefore)).toEqual(['', '', 'page', '']);
    expect(root.querySelector('style')).toBeNull();
    expect(root.lastElementChild).toBe(main);
    root.remove();
  });
});
