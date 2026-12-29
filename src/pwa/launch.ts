import { importMarkdown } from '../documents/importFiles';
import { libraryLoaded } from '../documents/library';
import { dictionaries } from '../i18n';
import { vaultDictionaries } from '../i18n/vault';
import { openDialog } from '../state/dialog';
import { notify } from '../state/notice';
import { getPreferences } from '../state/preferences';

/** Aún no está en los tipos de TypeScript. */
interface LaunchQueue {
  setConsumer: (consumer: (params: { files?: readonly FileSystemFileHandle[] }) => void) => void;
}

/** "Abrir con": copia los archivos en la bóveda y abre el primero. */
export async function openFiles(handles: readonly FileSystemFileHandle[]): Promise<void> {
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

let queue = Promise.resolve();

/** El navegador guarda los archivos hasta que alguien los pide: se puede descargar después. */
export function listenToLaunches(): void {
  const { launchQueue } = window as { launchQueue?: LaunchQueue };
  launchQueue?.setConsumer(({ files }) => {
    // De uno en uno: dos importaciones a la vez podrían elegir el mismo nombre.
    if (files?.length) queue = queue.then(() => openFiles(files));
  });
}
