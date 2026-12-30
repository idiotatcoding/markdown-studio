import type { DocumentTheme } from '../types';
import { measureCss, PAGE_HEIGHT, PAGE_WIDTH } from './styles';

/** Se reparte algo menos de lo que cabe: así cada página medida entra entera en la de papel. */
const SLACK = 10;

/** Las cajas de margen de la página, donde va el número. Sin ellas, tampoco sirve de nada en el índice. */
export const printsNumbers = (): boolean => 'CSSMarginRule' in window;

/**
 * Pone en el índice la página de cada apartado. Ningún navegador la da, así que se calcula: las
 * columnas parten el texto con las mismas reglas que el papel, y cada columna es una página. Lo que
 * empieza una página lleva después un salto obligado, para que al imprimir no se mueva a otra.
 */
export function numberPages(root: HTMLElement, theme: DocumentTheme): void {
  const main = root.querySelector('main');
  const toc = root.querySelector('.md-toc');
  if (!main || !toc) return;
  const style = document.createElement('style');
  style.textContent = measureCss(theme);
  root.append(style);

  const measure = <T>(content: Element, read: (pageOf: (rect?: DOMRect) => number) => T): T => {
    const columns = document.createElement('div');
    columns.style.cssText = `width: ${PAGE_WIDTH}mm; height: ${PAGE_HEIGHT - SLACK}mm; columns: 1; column-gap: 0; column-fill: auto;`;
    content.before(columns);
    columns.append(content);
    const { left, width } = columns.getBoundingClientRect();
    // Por el centro: hay títulos que sobresalen un poco por la izquierda.
    const pageOf = (rect?: DOMRect) =>
      rect ? Math.floor((rect.left + rect.width / 2 - left) / width) : 0;
    const result = read(pageOf);
    columns.replaceWith(content);
    return result;
  };

  const tocPages = measure(toc, (pageOf) => pageOf([...toc.querySelectorAll('li')].at(-1)?.getClientRects()[0]) + 1);
  const before = root.querySelectorAll('.md-cover').length + tocPages;

  measure(main, (pageOf) => {
    let last = 0;
    const starts: HTMLElement[] = [];
    for (const block of main.children) {
      const rects = block.getClientRects();
      if (rects.length === 0) continue;
      const from = pageOf(rects[0]);
      if (from > last) starts.push(block as HTMLElement);
      last = Math.max(last, pageOf(rects[rects.length - 1]));
    }
    for (const link of toc.querySelectorAll('a')) {
      const id = (link.getAttribute('href') ?? '').slice(1);
      const heading = main.querySelector(`[id="${CSS.escape(id)}"]`);
      const number = document.createElement('span');
      number.className = 'md-toc-page';
      number.textContent = String(before + pageOf(heading?.getClientRects()[0]) + 1);
      link.append(number);
    }
    return starts;
  }).forEach((block) => {
    block.style.breakBefore = 'page';
  });
  style.remove();
}
