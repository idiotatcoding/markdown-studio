import { getEditor } from '../editor/activeEditor';
import { insertImages } from '../editor/insertImages';
import { dictionaries } from '../i18n';
import { openDialog } from '../state/dialog';
import { notify } from '../state/notice';
import { getPreferences } from '../state/preferences';
import { filters } from './filters';
import type { FileEntry, ImportReport } from './importFiles';

/** La importación se descarga al usarla. */
async function run(
  collect: (module: typeof import('./importFiles')) => Promise<FileEntry[]> | FileEntry[],
): Promise<void> {
  const t = dictionaries[getPreferences().locale];
  let report: ImportReport | null;
  try {
    const module = await import('./importFiles');
    report = await module.importMarkdown(await collect(module), filters.get().folder ?? '');
  } catch {
    notify(t.loadFailed);
    return;
  }
  if (!report) return;
  if (report.renamed.length + report.skipped.length > 0) openDialog({ name: 'importReport', report });
  else notify(t.imported(report.imported));
}

export async function importFromPicker(files: File[]): Promise<void> {
  if (files.length > 0) await run((module) => module.fromPicker(files));
}

/**
 * Soltar archivos en cualquier parte los importa: el editor insertaría su contenido como texto. Si
 * solo son imágenes, van al documento abierto.
 */
export function listenToDrops(): () => void {
  const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;
  const onDragOver = (event: DragEvent) => {
    if (hasFiles(event)) event.preventDefault();
  };
  const onDrop = (event: DragEvent) => {
    if (!event.dataTransfer || !hasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    // Los elementos dejan de ser válidos al terminar el evento: se leen antes de esperar a nada.
    const items = [...event.dataTransfer.items].filter((item) => item.kind === 'file');
    const folders = items
      .map((item) => item.webkitGetAsEntry())
      .filter((entry) => entry !== null)
      .filter((entry) => entry.isDirectory);
    // La entrada de un archivo que no está en el disco no existe o, en Safari, no se puede leer.
    const files = items
      .filter((item) => !item.webkitGetAsEntry()?.isDirectory)
      .map((item) => item.getAsFile())
      .filter((file) => file !== null);
    const { view } = getEditor();
    const dropped = [...event.dataTransfer.files];
    if (view && dropped.length > 0 && dropped.every(({ type }) => type.startsWith('image/'))) {
      const inside = event.target instanceof Node && view.dom.contains(event.target);
      const at = inside ? view.posAtCoords({ x: event.clientX, y: event.clientY }) : null;
      insertImages(view, dropped, at);
      return;
    }
    void run(async (module) => [
      ...(await module.fromDrop(folders)),
      ...module.fromPicker(files),
    ]);
  };
  window.addEventListener('dragover', onDragOver);
  window.addEventListener('drop', onDrop, true);
  return () => {
    window.removeEventListener('dragover', onDragOver);
    window.removeEventListener('drop', onDrop, true);
  };
}
