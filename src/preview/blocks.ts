import type { RenderedBlock } from '../types';

export interface KeyedBlock extends RenderedBlock {
  key: number;
}

let lastKey = 0;

/** Conserva la clave de los bloques cuyo HTML no cambia, aunque se hayan movido de línea. */
export function keyBlocks(previous: KeyedBlock[], next: RenderedBlock[]): KeyedBlock[] {
  const available = new Map<string, KeyedBlock[]>();
  for (const block of previous) {
    const same = available.get(block.unsafeHtml);
    if (same) same.push(block);
    else available.set(block.unsafeHtml, [block]);
  }
  return next.map((block) => {
    const same = available.get(block.unsafeHtml)?.shift();
    if (same?.line === block.line) return same;
    return { ...block, key: same?.key ?? ++lastKey };
  });
}

/** Línea del documento, desde 0, de un elemento con `data-line` dentro de un bloque. */
export function lineOf(element: Element): number {
  const block = element.closest('.md-block');
  const start = Number(block?.getAttribute('data-line'));
  return element === block ? start : start + Number(element.getAttribute('data-line'));
}
