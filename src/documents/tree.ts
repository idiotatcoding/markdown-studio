import type { DocumentSummary, ListOrder } from '../types';

export type Row =
  | { kind: 'document'; doc: DocumentSummary; depth: number }
  | {
      kind: 'folder';
      /** Ruta completa. */
      path: string;
      name: string;
      depth: number;
      /** Documentos a la vista, también los de sus subcarpetas. */
      docs: DocumentSummary[];
      open: boolean;
    };

const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** `docs` llega con los modificados más tarde primero. */
export function sortDocuments(
  docs: readonly DocumentSummary[],
  order: ListOrder,
): readonly DocumentSummary[] {
  if (order === 'name') return [...docs].sort((a, b) => compare(a.nombre, b.nombre));
  if (order === 'created') return [...docs].sort((a, b) => b.creado - a.creado);
  return docs;
}

export const isInside = (path: string, folder: string): boolean =>
  path === folder || path.startsWith(`${folder}/`);

interface Folder {
  docs: DocumentSummary[];
  folders: Map<string, Folder>;
}

/** Filas del árbol: en cada nivel, primero las carpetas. `root` es la carpeta que se está viendo. */
export function treeRows(
  docs: readonly DocumentSummary[],
  closed: readonly string[],
  root: string | null,
): Row[] {
  const top: Folder = { docs: [], folders: new Map() };
  for (const doc of docs) {
    const path = root === null ? doc.carpeta : doc.carpeta.slice(root.length + 1);
    let folder = top;
    for (const name of path ? path.split('/') : []) {
      let next = folder.folders.get(name);
      if (!next) folder.folders.set(name, (next = { docs: [], folders: new Map() }));
      folder = next;
    }
    folder.docs.push(doc);
  }
  const within = ({ docs: own, folders }: Folder): DocumentSummary[] => [
    ...[...folders.values()].flatMap(within),
    ...own,
  ];
  const rows: Row[] = [];
  const add = ({ docs: own, folders }: Folder, parent: string | null, depth: number) => {
    for (const [name, folder] of [...folders].sort(([a], [b]) => compare(a, b))) {
      const path = parent === null ? name : `${parent}/${name}`;
      const open = !closed.includes(path);
      rows.push({ kind: 'folder', path, name, depth, docs: within(folder), open });
      if (open) add(folder, path, depth + 1);
    }
    for (const doc of own) rows.push({ kind: 'document', doc, depth });
  };
  add(top, root, 0);
  return rows;
}
