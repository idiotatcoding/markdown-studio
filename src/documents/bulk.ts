import { vaultDictionaries } from '../i18n/vault';
import { updateLinks } from '../navigation/renameLinks';
import { notify } from '../state/notice';
import { getPreferences, setPreferences } from '../state/preferences';
import type { DocumentId, DocumentSummary } from '../types';
import { attempt } from './actions';
import { announceDocuments } from './changes';
import { filters } from './filters';
import { library } from './library';
import { cleanFolder, uniqueName } from './model';
import { type Patch, patchDocuments } from './repository';
import { flush, session } from './session';
import { isInside } from './tree';

const v = () => vaultDictionaries[getPreferences().locale];

/**
 * Cambia de carpeta varios documentos a la vez, sin repetir nombres. Todo o nada. Devuelve null si
 * no se ha podido.
 */
async function relocate(
  targets: ReadonlyMap<DocumentId, string>,
  message: (moved: number) => string,
): Promise<number | null> {
  const { docs } = library.get();
  const used = new Map<string, Set<string>>();
  const namesOf = (folder: string) => {
    let names = used.get(folder);
    if (!names) used.set(folder, (names = new Set()));
    return names;
  };
  const moving: DocumentSummary[] = [];
  for (const doc of docs) {
    const folder = targets.get(doc.id);
    if (folder !== undefined && folder !== doc.carpeta) moving.push(doc);
    else if (!doc.enPapelera) namesOf(doc.carpeta).add(doc.nombre.toLowerCase());
  }
  const patches = new Map<DocumentId, Patch>();
  let renamed = 0;
  for (const { id, nombre, enPapelera } of moving) {
    const carpeta = targets.get(id) ?? '';
    const names = namesOf(carpeta);
    // Los de la papelera no ocupan nombre: se comprueba al restaurarlos.
    if (enPapelera || !names.has(nombre.toLowerCase())) patches.set(id, { carpeta });
    else {
      patches.set(id, { carpeta, nombre: uniqueName(nombre, names) });
      renamed++;
    }
    if (!enPapelera) names.add((patches.get(id)?.nombre ?? nombre).toLowerCase());
  }
  if (patches.size === 0) return 0;
  const done = await attempt(async () => {
    await patchDocuments(patches);
    await announceDocuments([...patches.keys()]);
    return true;
  });
  if (!done) return null;
  const moved = moving.filter(({ enPapelera }) => !enPapelera).length;
  const notice = [message(moved), renamed > 0 ? v().renamedToFit(renamed) : '']
    .filter(Boolean)
    .join(' ');
  notify(notice);
  const after = docs.map((doc) => ({ ...doc, ...patches.get(doc.id) }));
  // No se espera: con muchos documentos tarda, y el cambio ya está hecho.
  void updateLinks(docs, after, notice);
  return moved;
}

export async function moveDocuments(ids: readonly DocumentId[], folder: string): Promise<boolean> {
  const target = cleanFolder(folder);
  const moved = await relocate(new Map(ids.map((id) => [id, target])), (n) =>
    v().movedTo(n, target),
  );
  return moved !== null;
}

/** Cambia el nombre o el sitio de una carpeta, con sus subcarpetas y lo que tenga en la papelera. */
export async function renameFolder(from: string, name: string): Promise<void> {
  const to = cleanFolder(name);
  if (!to || to === from) return;
  const rename = (path: string) => (isInside(path, from) ? to + path.slice(from.length) : path);
  const inside = library.get().docs.filter(({ carpeta }) => isInside(carpeta, from));
  const targets = new Map(inside.map(({ id, carpeta }) => [id, rename(carpeta)]));
  if ((await relocate(targets, () => v().folderRenamed(to))) === null) return;
  const { folder } = filters.get();
  if (folder !== null) filters.set({ ...filters.get(), folder: rename(folder) });
  setPreferences({ closedFolders: [...new Set(getPreferences().closedFolders.map(rename))] });
}

export async function trashDocuments(ids: readonly DocumentId[]): Promise<boolean> {
  const done = await attempt(async () => {
    const open = session.get().doc?.id;
    if (open && ids.includes(open) && !(await flush())) throw new Error('Queda texto sin guardar');
    await patchDocuments(new Map(ids.map((id) => [id, { enPapelera: true }])));
    await announceDocuments([...ids]);
    notify(v().trashed(ids.length));
    return true;
  });
  return done ?? false;
}
