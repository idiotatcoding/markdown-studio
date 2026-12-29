import type { DocumentId, MarkdownDocument } from '../types';
import { addWithUniqueNames, attempt } from './actions';
import { clearFilters } from './filters';
import { library } from './library';
import { buildDocument, cleanFolder, cleanName } from './model';
import { openDocument } from './session';

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
const MARKDOWN = /\.(md|markdown)$/i;

export interface FileEntry {
  file: File;
  /** Ruta dentro de lo importado, sin el nombre del archivo. */
  folder: string;
}

export interface ImportReport {
  imported: number;
  /** Nombre original y nombre con el que se ha guardado. */
  renamed: [string, string][];
  skipped: { name: string; reason: 'type' | 'size' | 'read' }[];
}

export const fromPicker = (files: File[]): FileEntry[] =>
  files.map((file) => ({
    file,
    folder: file.webkitRelativePath.split('/').slice(0, -1).join('/'),
  }));

const isFile = (entry: FileSystemEntry): entry is FileSystemFileEntry => entry.isFile;
const isDirectory = (entry: FileSystemEntry): entry is FileSystemDirectoryEntry =>
  entry.isDirectory;

async function readDirectory(directory: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = directory.createReader();
  const entries: FileSystemEntry[] = [];
  for (;;) {
    // Cada llamada devuelve solo una parte.
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => {
      reader.readEntries(resolve, reject);
    });
    if (batch.length === 0) return entries;
    entries.push(...batch);
  }
}

export async function fromDrop(entries: FileSystemEntry[], folder = ''): Promise<FileEntry[]> {
  const found: FileEntry[] = [];
  for (const entry of entries) {
    if (isFile(entry)) {
      const file = await new Promise<File>((resolve, reject) => {
        entry.file(resolve, reject);
      });
      found.push({ file, folder });
    } else if (isDirectory(entry)) {
      const path = folder ? `${folder}/${entry.name}` : entry.name;
      found.push(...(await fromDrop(await readDirectory(entry), path)));
    }
  }
  return found;
}

/** UTF-8 y, si no lo es, UTF-16 con marca o la codificación habitual de Windows. */
export function decodeText(bytes: ArrayBuffer): string {
  const [first, second] = new Uint8Array(bytes);
  if (first === 0xff && second === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (first === 0xfe && second === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Añade los archivos como documentos nuevos. Nunca sobrescribe. */
export async function importMarkdown(
  entries: FileEntry[],
  into: string,
  /** `reuse`: si ya hay un documento con el mismo nombre y texto, lo abre en vez de repetirlo. */
  { reuse = false } = {},
): Promise<ImportReport | null> {
  const report: ImportReport = { imported: 0, renamed: [], skipped: [] };
  const docs: MarkdownDocument[] = [];
  let known: DocumentId | undefined;
  for (const { file, folder } of entries) {
    const skip = (reason: ImportReport['skipped'][number]['reason']) => {
      report.skipped.push({ name: file.name, reason });
    };
    if (!MARKDOWN.test(file.name)) skip('type');
    else if (file.size > MAX_IMPORT_BYTES) skip('size');
    else {
      try {
        const modificado = file.lastModified || Date.now();
        const doc = await buildDocument({
          nombre: cleanName(file.name.replace(MARKDOWN, '')) || file.name,
          contenido: decodeText(await file.arrayBuffer()),
          carpeta: cleanFolder(`${into}/${folder}`),
          modificado,
          creado: modificado,
        });
        const same = reuse
          ? library
              .get()
              .docs.find(
                ({ nombre, contentHash, enPapelera }) =>
                  !enPapelera && nombre === doc.nombre && contentHash === doc.contentHash,
              )
          : undefined;
        if (same) known ??= same.id;
        else docs.push(doc);
      } catch {
        skip('read');
      }
    }
  }
  const saved = await attempt(() => addWithUniqueNames(docs));
  if (!saved) return null;
  report.imported = saved.length;
  saved.forEach(({ nombre }, index) => {
    const original = docs[index]?.nombre ?? nombre;
    if (original !== nombre) report.renamed.push([original, nombre]);
  });
  const first = saved[0]?.id ?? known;
  if (first) {
    clearFilters();
    await openDocument(first);
  }
  return report;
}
