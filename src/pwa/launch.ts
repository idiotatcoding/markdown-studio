import { createDocument } from '../documents/actions';
import { addWithUniqueNames, attempt } from '../documents/writes';
import { clearFilters } from '../documents/filters';
import { importMarkdown } from '../documents/importFiles';
import { libraryLoaded } from '../documents/library';
import { buildDocument, cleanName } from '../documents/model';
import { openDocument } from '../documents/session';
import { dictionaries } from '../i18n';
import { vaultDictionaries } from '../i18n/vault';
import { openDialog } from '../state/dialog';
import { notify } from '../state/notice';
import { getPreferences } from '../state/preferences';

/** Aún no está en los tipos de TypeScript. */
interface LaunchQueue {
  setConsumer: (
    consumer: (params: { files?: readonly FileSystemFileHandle[]; targetURL?: string }) => void,
  ) => void;
}

/** "Abrir con": copia los archivos en la bóveda y abre el primero. */
async function openFiles(handles: readonly FileSystemFileHandle[]): Promise<void> {
  const { locale } = getPreferences();
  let files: File[];
  try {
    files = await Promise.all(handles.map((handle) => handle.getFile()));
  } catch {
    notify(dictionaries[locale].openFailed);
    return;
  }
  await libraryLoaded(); // Al arrancar, los nombres que ya existen aún se están leyendo.
  const entries = files.map((file) => ({ file, folder: '' }));
  const report = await importMarkdown(entries, '', { reuse: true });
  if (!report) return;
  if (report.renamed.length + report.skipped.length > 0) openDialog({ name: 'importReport', report });
  else if (report.imported > 0) notify(vaultDictionaries[locale].openedCopy);
}

/** Un texto que llega de otra aplicación se guarda en un documento nuevo. */
async function receive(title: string, text: string): Promise<void> {
  const firstLine = text.split('\n').find((line) => line.trim() !== '') ?? '';
  const nombre =
    cleanName(title) ||
    cleanName(firstLine.replace(/^#+\s/, '')).slice(0, 60).trim() ||
    dictionaries[getPreferences().locale].untitled;
  await attempt(async () => {
    const [doc] = await addWithUniqueNames([await buildDocument({ nombre, contenido: text })]);
    if (!doc) return;
    clearFilters();
    await openDocument(doc.id);
  });
}

/** Accesos rápidos de la aplicación instalada y texto compartido desde otra. */
export async function openAddress(address: string): Promise<void> {
  const { searchParams: params, hash } = new URL(address);
  if (LINK.test(hash)) {
    const [{ readLink }, { findCopy }] = await Promise.all([
      import('../share/link'),
      import('../share/copies'),
    ]);
    const shared = await readLink(hash);
    const copy = shared ? await findCopy(shared) : undefined;
    await libraryLoaded(); // Para saber si la copia sigue aquí.
    openDialog({ name: 'received', shared, copy });
    return;
  }
  const get = (name: string) => params.get(name)?.trim() ?? '';
  const [title, text, url] = [get('title'), get('text'), get('url')];
  await libraryLoaded();
  if (params.has('new')) await createDocument('blank', '');
  else if (params.has('search')) openDialog({ name: 'search' });
  else if (title || text || url) {
    await receive(title, [text, text.includes(url) ? '' : url].filter(Boolean).join('\n\n') || title);
  }
}

/** Un documento que va dentro del enlace. */
const LINK = /^#doc(=|%3d)/i;

let queue = Promise.resolve();

/** El navegador guarda los archivos hasta que alguien los pide: se puede descargar después. */
export function listenToLaunches(): void {
  const { launchQueue } = window as { launchQueue?: LaunchQueue };
  let first: string | null = location.href;
  const openCurrent = () => {
    if (!location.search && !LINK.test(location.hash)) return;
    const address = location.href;
    // Al recargar no se repite, y el texto compartido no se queda en la dirección.
    history.replaceState(history.state, '', location.pathname);
    queue = queue.then(() => openAddress(address));
  };
  openCurrent();
  // Un enlace pegado en la barra de direcciones con la aplicación ya abierta no recarga la página.
  window.addEventListener('hashchange', openCurrent);
  launchQueue?.setConsumer(({ files, targetURL }) => {
    // Al abrirse, la aplicación recibe también la dirección con la que ha empezado.
    const repeated = targetURL === first;
    first = null;
    if (targetURL && !repeated) queue = queue.then(() => openAddress(targetURL));
    // De uno en uno: dos importaciones a la vez podrían elegir el mismo nombre.
    if (files?.length) queue = queue.then(() => openFiles(files));
  });
}
