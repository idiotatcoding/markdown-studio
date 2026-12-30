import { expect, it } from 'vitest';
import { es } from '../i18n/es';
import { findWikiLinks, renderMarkdown } from './markdown';
import { sanitizers } from './sanitize';

const { callouts, footnotes, footnoteBack } = es;
const blocks = (markdown: string) => renderMarkdown(markdown, { callouts, footnotes, footnoteBack });

function dom(markdown: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = blocks(markdown)
    .map(({ unsafeHtml }) => sanitizers.user(unsafeHtml))
    .join('');
  return root;
}

const cards = (markdown: string) =>
  [...dom(markdown).querySelectorAll('dl.md-cards > div.md-card')].map((card) =>
    [...card.children].map((side) => side.innerHTML),
  );
const questions = (markdown: string) => blocks(markdown).flatMap((block) => block.questions ?? []);

it('una por línea, con su formato, también en una lista', () => {
  const text = '**Uno** y $x$ :: *dos*\n`a :: b` :: c :: d\n\n- tres :: cuatro\n- nada';
  expect(cards(text)).toEqual([
    ['<strong>Uno</strong> y <span class="md-math">x</span>', '<em>dos</em>'],
    ['<code>a :: b</code>', 'c :: d'],
    ['tres', 'cuatro'],
  ]);
  expect(questions(text)).toEqual(['Uno y x', 'a :: b', 'tres']);
  expect(dom(text).querySelector('li:last-child')).toHaveTextContent('nada');
});

it('una línea sin separador sigue la respuesta', () => {
  expect(cards('a :: b\nc\nd :: e')).toEqual([
    ['a', 'b\nc'],
    ['d', 'e'],
  ]);
});

it('lo que solo se parece a una tarjeta se queda como está', () => {
  for (const text of [
    'std::vector',
    '`a :: b`',
    'a \\:: b',
    '**a :: b**',
    'texto\na :: b',
    ' :: b',
    'a :: ',
    '# a :: b',
    '- [ ] a :: b',
    '| a :: b |\n| --- |\n| c :: d |',
    '```\na :: b\n```',
  ]) {
    expect(cards(text), text).toEqual([]);
    expect(questions(text), text).toEqual([]);
  }
  expect(dom('a \\:: b').textContent.trim()).toBe('a :: b');
  expect(dom('- [ ] a :: b').querySelector('.md-task')).not.toBeNull();
});

it('conserva las líneas, para sincronizar el desplazamiento, y los enlaces a otros documentos', () => {
  const text = 'x\n\na :: b\nc :: [[Otro]]';
  expect(blocks(text)[1]?.line).toBe(2);
  const lines = [...dom(text).querySelectorAll('.md-card')].map((card) => card.getAttribute('data-line'));
  expect(lines).toEqual(['0', '1']);
  const [link] = findWikiLinks(text);
  expect(text.slice(link?.from, link?.to)).toBe('[[Otro]]');
});

it('el HTML de una tarjeta se sanea como el resto', () => {
  expect(dom('<img src=x onerror=alert(1)> a :: <script>b</script> c').innerHTML).not.toMatch(/onerror|script/);
});
