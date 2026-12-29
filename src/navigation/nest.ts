import type { Heading } from '../types';

export interface Entry {
  heading: Heading;
  children: Entry[];
}

/** De la lista de encabezados al árbol del índice, aunque se salte algún nivel. */
export function nest(headings: readonly Heading[]): Entry[] {
  const root: Entry[] = [];
  const open: Entry[] = [];
  for (const heading of headings) {
    while (open.length > 0 && (open.at(-1)?.heading.level ?? 0) >= heading.level) open.pop();
    const entry = { heading, children: [] };
    (open.at(-1)?.children ?? root).push(entry);
    open.push(entry);
  }
  return root;
}
