import { describe, expect, it } from 'vitest';
import { es } from '../i18n/es';
import { findHeadings, findWikiLinks, renderMarkdown } from './markdown';
import { sanitizers } from './sanitize';

const labels = {
  callouts: es.callouts,
  footnotes: es.footnotes,
  footnoteBack: es.footnoteBack,
};
const blocks = (markdown: string) => renderMarkdown(markdown, labels);

/** Lo que llega a la página: bloques saneados. */
function dom(markdown: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = blocks(markdown)
    .map(({ unsafeHtml }) => sanitizers.user(unsafeHtml))
    .join('');
  return root;
}
const math = (markdown: string) =>
  [...dom(markdown).querySelectorAll('.md-math')].map((element) => element.textContent);

describe('GFM', () => {
  it('conserva la alineación de las tablas como clases, sin style', () => {
    const table = dom(
      '| Izquierda | Centro | Derecha |\n|:----------|:------:|--------:|\n| a         | b      | c       |',
    );
    const cells = [...table.querySelectorAll('td')].map((cell) => cell.outerHTML);
    expect(cells).toEqual([
      '<td class="md-align-left">a</td>',
      '<td class="md-align-center">b</td>',
      '<td class="md-align-right">c</td>',
    ]);
    expect(table.querySelector('[style]')).toBeNull();
    expect(dom('| a |\n| --- |\n| b |').querySelector('td')?.outerHTML).toBe('<td>b</td>');
    const own = dom('<table><tr><td style="text-align:center">x</td></tr></table>');
    expect(own.querySelector('td')?.outerHTML).toBe('<td>x</td>');
  });

  it('tachado, autoenlaces y tareas anidadas', () => {
    expect(dom('~~a~~').querySelector('s')).toHaveTextContent('a');
    const links = [...dom('https://a.com www.b.com c@d.com README.md').querySelectorAll('a')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://a.com',
      'http://www.b.com',
      'mailto:c@d.com',
    ]);
    const tasks = [...dom('- [x] uno\n    - [ ] **dos** y más\n- [y] no').querySelectorAll('input')];
    expect(tasks.map((task) => [task.checked, task.getAttribute('aria-label')])).toEqual([
      [true, 'uno'],
      [false, 'dos y más'],
    ]);
  });

  it('notas al pie con retorno', () => {
    const root = dom('a[^x]\n\n[^x]: nota');
    const reference = root.querySelector('sup a');
    const back = root.querySelector('.md-footnote-back');
    const target = (link: Element | null | undefined) =>
      root.querySelector(`#user-content-${link?.getAttribute('href')?.slice(1) ?? ''}`);
    expect(target(reference)).toHaveTextContent('nota');
    expect(target(back)).toBe(reference);
    expect(back).toHaveAccessibleName('Volver a la referencia 1');
  });

  it.each(['note', 'tip', 'important', 'warning', 'caution'] as const)('callout %s', (kind) => {
    const callout = dom(`> [!${kind.toUpperCase()}]\n> texto`).querySelector(`.md-callout-${kind}`);
    expect(callout?.firstElementChild).toHaveTextContent(es.callouts[kind]);
    expect(callout?.lastElementChild).toHaveTextContent('texto');
  });

  it('una cita normal, o con texto tras la marca, sigue siendo una cita', () => {
    expect(dom('> hola').querySelector('blockquote')).not.toBeNull();
    expect(dom('> [!NOTE] hola').querySelector('blockquote')).not.toBeNull();
    expect(dom('> [!OTRO]\n> hola').querySelector('blockquote')).not.toBeNull();
  });

  it('identificadores de encabezado únicos y con prefijo', () => {
    const ids = [...dom('# Hola, Ñu!\n\n# Hola ñu\n\n# !').children].map(({ id }) => id);
    expect(ids).toEqual([
      'user-content-hola-ñu',
      'user-content-hola-ñu-1',
      'user-content-seccion',
    ]);
  });

  it('oculta el frontmatter solo al principio', () => {
    expect(dom('---\ntitle: a\n---\n\nhola')).toHaveTextContent(/^hola$/);
    expect(dom('hola\n\n---\n\ntitle: a').querySelector('hr')).not.toBeNull();
    expect(dom('---\n\ntexto').querySelector('hr')).not.toBeNull();
  });
});

describe('fórmulas', () => {
  it('en línea y en bloque', () => {
    expect(math('a $x^2$ b $$y$$')).toEqual(['x^2', 'y']);
    expect(math('$$\na < b\n$$')).toEqual(['a < b']);
    expect(math('```math\nz\n```')).toEqual(['z\n']);
  });

  it('no confunde precios, código ni bloques sin cerrar', () => {
    expect(math('cuesta $5 y $10')).toEqual([]);
    expect(math('`$x$` y \\$x$')).toEqual([]);
    expect(math('$$\nsin cerrar\n\n# Título')).toEqual([]);
    expect(dom('$$\nsin cerrar\n\n# Título').querySelector('h1')).not.toBeNull();
  });
});

describe('bloques', () => {
  it('cada bloque conoce su línea y las interiores son relativas', () => {
    const [first, second] = blocks('uno\n\n- a\n- b');
    expect([first?.line, second?.line]).toEqual([0, 2]);
    expect(second?.unsafeHtml).toContain('<li data-line="1">');
    expect(blocks('cero\n\nuno\n\n- a\n- b')[2]?.unsafeHtml).toBe(second?.unsafeHtml);
  });

  it('no parte el HTML que abarca varios bloques', () => {
    const result = blocks('<details>\n<summary>s</summary>\n\n**a**\n\n</details>\n\nfin');
    expect(result).toHaveLength(2);
    expect(dom('<details>\n\n**a**\n\n</details>').querySelector('details strong')).not.toBeNull();
    expect(blocks('<div>\n\n<p>\n\na\n\n</div>\n\nb')).toHaveLength(2);
    // Sin cerrar, solo cuenta el bloque que la abre.
    expect(blocks('<p align="center">\n\na\n\nb')).toHaveLength(3);
    expect(blocks('<div>\n\n<details>\n\na\n\n</details>\n\nb')).toHaveLength(3);
    expect(blocks('<br>\n\na')).toHaveLength(2);
  });

  it('renderiza un documento de más de 100 KB', () => {
    const text = '## Sección\n\nUn párrafo con **formato** y `código`.\n\n- [ ] tarea\n\n'.repeat(2000);
    expect(text.length).toBeGreaterThan(100_000);
    expect(blocks(text)).toHaveLength(6000);
  });
});

describe('enlaces a otros documentos', () => {
  const links = (markdown: string) =>
    [...dom(markdown).querySelectorAll('.md-wikilink')].map((link) => [
      link.textContent,
      decodeURIComponent(link.getAttribute('href') ?? ''),
    ]);

  it('admiten carpeta y texto propio, y se escapan', () => {
    expect(links('Ver [[Plan]], [[casa/Mi plan]] y [[Plan|el plan]].')).toEqual([
      ['Plan', '#wiki/Plan'],
      ['casa/Mi plan', '#wiki/casa/Mi plan'],
      ['el plan', '#wiki/Plan'],
    ]);
    expect(links('[[a" onclick="x|<b>b</b>]]')).toEqual([['<b>b</b>', '#wiki/a" onclick="x']]);
    expect(dom('[[a" onclick="x]]').querySelector('[onclick]')).toBeNull();
    expect(links('| a |\n| --- |\n| [[Plan\\|texto]] |')).toEqual([['texto', '#wiki/Plan']]);
  });

  it('no cambian los enlaces normales, el código ni los corchetes sueltos', () => {
    expect(links('[[1]](https://a.com) `[[a]]` [[]] [[ ]] [[a\n\n    [[b]]')).toEqual([]);
    expect(dom('[[1]](https://a.com)').querySelector('a')).toHaveTextContent('[1]');
  });

  it('se encuentran con su posición y su línea', () => {
    const text = '# T\n\nuno [[A]] y [[B|b]]\n- [[A]]\n\n```\n[[C]]\n```\n';
    const found = findWikiLinks(text);
    expect(found.map(({ target, context }) => [target, context])).toEqual([
      ['A', 'uno [[A]] y [[B|b]]'],
      ['B', 'uno [[A]] y [[B|b]]'],
      ['A', '- [[A]]'],
    ]);
    expect(found.map(({ from, to }) => text.slice(from, to))).toEqual(['[[A]]', '[[B|b]]', '[[A]]']);
  });

  it('su posición es la del enlace aunque se repita en el código, en una tabla o en una nota', () => {
    const text = [
      'Uno[^n] `[[A]]` y [[A]]^[dos `[[A]]` y [[A]]]',
      '',
      '[^n]: Nota con [[A|x]]',
      '',
      '| `[[A]]` | [[B]] |',
      '| --- | --- |',
      '| | `[[A\\|t]]` [[A\\|t]] |',
      '| [[A]] | [[A]] |',
      '',
      '> - `[[A]]`',
      '>   [[A]]',
    ].join('\n');
    const found = findWikiLinks(text);
    // Todo lo que está en código se borra: lo que queda son exactamente los enlaces.
    const bare = text.replace(/`[^`]*`/g, (code) => ' '.repeat(code.length));
    const expected = [...bare.matchAll(/\[\[[^\]]*\]\]/g)].map(({ index, 0: link }) => [index, link]);
    expect(found.map(({ from, to }) => [from, text.slice(from, to)])).toEqual(expected);
    expect(expected).toHaveLength(8);
  });
});

describe('índice', () => {
  it('no cuenta el código, los comentarios ni el frontmatter, y usa los id de la vista previa', () => {
    const text = [
      '---',
      'title: a',
      '---',
      '# Uno **dos**',
      '```',
      '# no',
      '```',
      '<!--',
      '# no',
      '-->',
      'Tres',
      '---',
      '    # no',
      '## Uno dos',
    ].join('\n');
    expect(findHeadings(text)).toEqual([
      { level: 1, text: 'Uno dos', line: 3, slug: 'uno-dos' },
      { level: 2, text: 'Tres', line: 10, slug: 'tres' },
      { level: 2, text: 'Uno dos', line: 13, slug: 'uno-dos-1' },
    ]);
    const ids = [...dom(text).querySelectorAll('h1, h2')].map(({ id }) => id);
    expect(ids).toEqual(['user-content-uno-dos', 'user-content-tres', 'user-content-uno-dos-1']);
  });
});
