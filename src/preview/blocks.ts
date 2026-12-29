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

/**
 * Bloques nuevos que se añaden a la página de una vez. Cada uno se sanea y se prepara: los de un
 * documento de 1 MB juntos la bloqueaban varios segundos.
 */
export const MOUNT_STEP = 100;

/** Los que ya estaban en la página y los primeros de los que faltan. */
export function nextToMount(all: KeyedBlock[], mounted: KeyedBlock[]): KeyedBlock[] {
  if (all.length <= MOUNT_STEP) return all;
  const known = new Set(mounted.map(({ key }) => key));
  let left = MOUNT_STEP;
  const next = all.filter(({ key }) => known.has(key) || left-- > 0);
  return next.length === all.length ? all : next;
}

/** Línea del documento, desde 0, de un elemento con `data-line` dentro de un bloque. */
export function lineOf(element: Element): number {
  const block = element.closest('.md-block');
  const start = Number(block?.getAttribute('data-line'));
  return element === block ? start : start + Number(element.getAttribute('data-line'));
}

/** Bloques que pueden ser más anchos que la página y se desplazan por dentro. */
export const SCROLLABLE = '.md-code pre, .md-table, .md-math-display';
