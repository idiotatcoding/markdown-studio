import { createStore } from '../state/store';
import type { DocumentSummary } from '../types';

export interface Filters {
  scope: 'all' | 'favorites' | 'trash';
  /** null para todas. */
  folder: string | null;
  /** El documento debe tenerlas todas. */
  tags: readonly string[];
}

const NO_FILTERS: Filters = { scope: 'all', folder: null, tags: [] };

export const filters = createStore<Filters>(NO_FILTERS);

/** Quita los filtros. Se mantiene la carpeta indicada si ya se estaba viendo. */
export function clearFilters(keepFolder?: string): void {
  const { folder } = filters.get();
  filters.set(keepFolder && folder === keepFolder ? { ...NO_FILTERS, folder } : NO_FILTERS);
}

export const isFiltered = ({ scope, folder, tags }: Filters): boolean =>
  scope !== 'all' || folder !== null || tags.length > 0;

const inFolder = (doc: DocumentSummary, folder: string): boolean =>
  doc.carpeta === folder || doc.carpeta.startsWith(`${folder}/`);

export function filterDocuments(
  docs: readonly DocumentSummary[],
  { scope, folder, tags }: Filters,
): DocumentSummary[] {
  return docs.filter(
    (doc) =>
      doc.enPapelera === (scope === 'trash') &&
      (scope !== 'favorites' || doc.favorito) &&
      (folder === null || inFolder(doc, folder)) &&
      tags.every((tag) => doc.etiquetas.includes(tag)),
  );
}

export interface Counts {
  all: number;
  favorites: number;
  trash: number;
  /** Incluye las carpetas intermedias. El número cuenta también las subcarpetas. */
  folders: [string, number][];
  tags: [string, number][];
}

const byName = ([a]: [string, number], [b]: [string, number]) => a.localeCompare(b);

export function countDocuments(docs: readonly DocumentSummary[]): Counts {
  const active = docs.filter((doc) => !doc.enPapelera);
  const folders = new Map<string, number>();
  const tags = new Map<string, number>();
  const add = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1);
  for (const doc of active) {
    const parts = doc.carpeta ? doc.carpeta.split('/') : [];
    parts.forEach((_, index) => add(folders, parts.slice(0, index + 1).join('/')));
    for (const tag of doc.etiquetas) add(tags, tag);
  }
  return {
    all: active.length,
    favorites: active.filter((doc) => doc.favorito).length,
    trash: docs.length - active.length,
    folders: [...folders].sort(byName),
    tags: [...tags].sort(byName),
  };
}
