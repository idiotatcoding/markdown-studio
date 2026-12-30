import { readDocumentData } from '../frontmatter/documentData';
import { MAX_ASSET_BYTES, saveAsset } from '../storage/assets';
import { readZip } from '../storage/zip';
import type { DocumentId, MarkdownDocument } from '../types';
import { addWithUniqueNames, attempt } from './writes';
import { clearFilters } from './filters';
import { imageType, isImageFile, replaceImages, resolvePath } from './images';
import { library } from './library';
import { buildDocument, cleanFolder, cleanName } from './model';
import { openDocument } from './session';

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
const MARKDOWN = /\.(md|markdown)$/i;
const ZIP = /\.zip$/i;
/** Lo que puede ocupar un .zip ya descomprimido: uno pequeño puede contener muchísimo. */
const MAX_ZIP_BYTES = 2 * 1024 * 1024 * 1024;

export interface FileEntry {
  file: File;
  /** Ruta dentro de lo importado, sin el nombre del archivo. */
  folder: string;
}

export interface ImportReport {
  imported: number;
  /** Nombre original y nombre con el que se ha guardado. */
  renamed: [string, string][];
  /** `image`: no admitida o demasiado grande. `unused`: ningún documento importado la usa. */
  skipped: { name: string; reason: 'type' | 'size' | 'read' | 'image' | 'unused' }[];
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

const maxBytes = (name: string) => (isImageFile(name) ? MAX_ASSET_BYTES : MAX_IMPORT_BYTES);

/** Lo que contiene un .zip y sirve para importar. */
async function openZip(
  { file, folder: into }: FileEntry,
  skipped: ImportReport['skipped'],
): Promise<FileEntry[]> {
  const found: FileEntry[] = [];
  let total = 0;
  for (const { name: path, size, read } of await readZip(file)) {
    // Lo que añaden macOS y otros programas no es de la persona.
    if (/(^|\/)(\.|__MACOSX\/)/.test(path)) continue;
    const parts = path.split('/');
    const name = parts.pop() ?? '';
    if (!MARKDOWN.test(name) && !isImageFile(name)) {
      skipped.push({ name, reason: 'type' });
      continue;
    }
    if (size > maxBytes(name) || (total += size) > MAX_ZIP_BYTES) {
      skipped.push({ name, reason: isImageFile(name) ? 'image' : 'size' });
      continue;
    }
    const bytes = await read().catch(() => null);
    const folder = [into, ...parts].filter(Boolean).join('/');
    if (bytes) found.push({ file: new File([bytes], name), folder });
    else skipped.push({ name, reason: 'read' });
  }
  return found;
}

/** Sustituye cada .zip por lo que contiene. */
async function openZips(entries: FileEntry[], skipped: ImportReport['skipped']): Promise<FileEntry[]> {
  const found: FileEntry[] = [];
  for (const entry of entries) {
    if (!ZIP.test(entry.file.name)) found.push(entry);
    else {
      const inside = await openZip(entry, skipped).catch(() => null);
      if (inside) found.push(...inside);
      else skipped.push({ name: entry.file.name, reason: 'read' });
    }
  }
  return found;
}

/** Guarda las imágenes importadas la primera vez que un documento las usa. */
class ImageFinder {
  private readonly byPath = new Map<string, FileEntry>();
  private readonly byName = new Map<string, FileEntry>();
  private readonly saved = new Map<FileEntry, Promise<string | null>>();

  constructor(private readonly images: FileEntry[]) {
    for (const entry of images) {
      const name = entry.file.name.normalize('NFC');
      this.byPath.set(resolvePath(encodeURIComponent(entry.file.name), entry.folder) ?? '', entry);
      if (!this.byName.has(name)) this.byName.set(name, entry);
    }
  }

  find(target: string, folder: string, wiki: boolean): Promise<string | null> {
    const path = resolvePath(target, folder);
    const entry =
      (path === null ? undefined : this.byPath.get(path)) ??
      // Obsidian escribe la ruta desde la raíz o solo el nombre.
      (wiki ? (this.byPath.get(target.normalize('NFC')) ?? this.byName.get(target.normalize('NFC'))) : undefined);
    if (!entry) return Promise.resolve(null);
    let url = this.saved.get(entry);
    if (!url) {
      url = this.save(entry);
      this.saved.set(entry, url);
    }
    return url;
  }

  private async save({ file }: FileEntry): Promise<string | null> {
    const type = imageType(file.name);
    if (!type || file.size > MAX_ASSET_BYTES) return null;
    try {
      return `asset:${await saveAsset(new Blob([file], { type }), file.name)}`;
    } catch {
      return null; // Sin espacio para ella, el documento se importa igual.
    }
  }

  async skipped(): Promise<ImportReport['skipped']> {
    const skipped: ImportReport['skipped'] = [];
    for (const entry of this.images) {
      const { name } = entry.file;
      const url = this.saved.get(entry);
      if (!url) skipped.push({ name, reason: 'unused' });
      else if ((await url) === null) skipped.push({ name, reason: 'image' });
    }
    return skipped;
  }
}

async function readDocument(
  { file, folder }: FileEntry,
  into: string,
  images: ImageFinder,
): Promise<MarkdownDocument> {
  const modificado = file.lastModified || Date.now();
  const text = decodeText(await file.arrayBuffer());
  return buildDocument({
    ...readDocumentData(text),
    nombre: cleanName(file.name.replace(MARKDOWN, '')) || file.name,
    contenido: await replaceImages(text, (target, wiki) => images.find(target, folder, wiki)),
    carpeta: cleanFolder(`${into}/${folder}`),
    modificado,
    creado: modificado,
  });
}

const findSame = ({ nombre, contentHash }: MarkdownDocument): DocumentId | undefined =>
  library
    .get()
    .docs.find(
      (doc) => !doc.enPapelera && doc.nombre === nombre && doc.contentHash === contentHash,
    )?.id;

/** Añade los archivos como documentos nuevos, con sus imágenes. Nunca sobrescribe. */
export async function importMarkdown(
  entries: FileEntry[],
  into: string,
  /** `reuse`: si ya hay un documento con el mismo nombre y texto, lo abre en vez de repetirlo. */
  { reuse = false } = {},
): Promise<ImportReport | null> {
  const report: ImportReport = { imported: 0, renamed: [], skipped: [] };
  const docs: MarkdownDocument[] = [];
  const files = await openZips(entries, report.skipped);
  const isImage = ({ file }: FileEntry) => isImageFile(file.name);
  const images = new ImageFinder(files.filter(isImage));
  let known: DocumentId | undefined;
  for (const entry of files.filter((file) => !isImage(file))) {
    const { name, size } = entry.file;
    if (!MARKDOWN.test(name)) report.skipped.push({ name, reason: 'type' });
    else if (size > MAX_IMPORT_BYTES) report.skipped.push({ name, reason: 'size' });
    else {
      const doc = await readDocument(entry, into, images).catch(() => null);
      const same = doc && reuse ? findSame(doc) : undefined;
      if (!doc) report.skipped.push({ name, reason: 'read' });
      else if (same) known ??= same;
      else docs.push(doc);
    }
  }
  report.skipped.push(...(await images.skipped()));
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
