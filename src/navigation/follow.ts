import { library } from '../documents/library';
import { buildDocument, cleanFolder } from '../documents/model';
import { openDocument, session } from '../documents/session';
import { addWithUniqueNames, attempt } from '../documents/writes';
import { focusEditor } from '../editor/activeEditor';
import { openDialog } from '../state/dialog';
import { createResolver } from './links';

/** Abre el documento enlazado o, si no existe, propone crearlo. */
export async function followLink(target: string): Promise<void> {
  const { doc: current } = session.get();
  if (!current) return; // Sin almacenamiento no hay otros documentos.
  const doc = createResolver(library.get().docs)(target, current.carpeta);
  if (!doc) openDialog({ name: 'createLinked', target });
  else if (doc.id !== current.id && (await openDocument(doc.id))) focusEditor();
}

/** Sin carpeta escrita, el documento nuevo va junto al que lo enlaza. */
export async function createLinked(target: string): Promise<void> {
  await attempt(async () => {
    const parts = cleanFolder(target).split('/');
    const nombre = parts.pop() ?? '';
    const carpeta = parts.join('/') || (session.get().doc?.carpeta ?? '');
    const [doc] = await addWithUniqueNames([await buildDocument({ nombre, contenido: '', carpeta })]);
    if (doc && (await openDocument(doc.id))) focusEditor();
  });
}
