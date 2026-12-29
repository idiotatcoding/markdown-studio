import { parsePreferences } from '../state/preferences';
import { fromBase64, toBase64 } from '../storage/base64';
import { sha256 } from '../storage/hash';
import {
  type Asset,
  type BackupReminderSettings,
  type DocumentTheme,
  type MarkdownDocument,
  type DriveSettings,
  type Preferences,
  type Tombstone,
} from '../types';
import { isSupportedImage, MAX_ASSET_BYTES } from '../storage/assets';
import { parseTheme } from '../themes/format';
import { parseSettings } from '../sync/state';
import { PRESET_NAMES } from '../themes/library';
import { parseReminder } from './reminder';

const TYPE = 'markdown-studio-backup';
/** La 1 llevaba cada imagen dentro de `payload.assets`. Se sigue leyendo. */
const VERSION = 2;
/** Fin de la primera línea. Después va una imagen por línea. */
const IMAGES = '"images":[';
const CHUNK = 8 * 1024 * 1024;

/** Lo que hay que escribir para volver a conectar. No activa nada ni lleva permisos. */
export type DriveBackup = Pick<DriveSettings, 'clientId' | 'folderName' | 'autoSync'>;

interface Settings {
  preferences: Preferences;
  reminder: BackupReminderSettings;
  /** null si no se había configurado. */
  drive: DriveBackup | null;
}

interface Payload {
  documents: MarkdownDocument[];
  tombstones: Tombstone[];
  /** Los datos van aparte, en `images`; `hash` permite comprobarlos. */
  assets: Omit<Asset, 'data'>[];
  themes: DocumentTheme[];
  settings: Settings;
}

export interface VaultContents extends Omit<Payload, 'assets'> {
  assets: Asset[];
}

const describeAsset = ({ id, nombre, mimeType, size, hash, creado }: Asset) => ({
  id,
  nombre,
  mimeType,
  size,
  hash,
  creado,
});

/**
 * JSON con una suma SHA-256 de `payload` tal como lo escribe `JSON.stringify`. Se monta por partes:
 * con muchas imágenes no cabe en un solo texto.
 */
export async function serializeBackup({ assets, ...vault }: VaultContents): Promise<Blob> {
  const payload: Payload = { ...vault, assets: assets.map(describeAsset) };
  const text = JSON.stringify(payload);
  const header = {
    type: TYPE,
    schemaVersion: VERSION,
    createdAt: new Date().toISOString(),
    checksum: await sha256(text),
  };
  const parts: BlobPart[] = [`${JSON.stringify(header).slice(0, -1)},"payload":${text},${IMAGES}`];
  // De una en una: así solo hay una imagen en memoria.
  for (const [index, { id, data }] of assets.entries()) {
    const line = [index > 0 ? ',' : '', `\n{"id":"${id}","base64":"`, await toBase64(data), '"}'];
    parts.push(new Blob(line));
  }
  parts.push('\n]}');
  return new Blob(parts, { type: 'application/json' });
}

async function* readLines(file: Blob): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let pending: string[] = [];
  for (let start = 0; start < file.size; start += CHUNK) {
    const bytes = await file.slice(start, start + CHUNK).arrayBuffer();
    const [first = '', ...others] = decoder.decode(bytes, { stream: true }).split('\n');
    pending.push(first);
    for (const next of others) {
      yield pending.join('');
      pending = [next];
    }
  }
  yield pending.join('');
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function* parseLines(lines: AsyncGenerator<string>): AsyncGenerator {
  for await (const line of lines) yield parseJson(line.replace(/,$/, ''));
}

type Images = Iterable<unknown> | AsyncIterable<unknown>;

/** Lo que va en la primera línea y las imágenes, que se leen según se piden. */
async function openBackup(file: Blob): Promise<{ head: unknown; images: Images }> {
  const lines = readLines(file);
  const first = await lines.next();
  if (!first.done && first.value.endsWith(IMAGES)) {
    return { head: parseJson(`${first.value}]}`), images: parseLines(lines) };
  }
  // De la versión 1, o cambiado por otro programa.
  const head = parseJson(await file.text());
  const { payload, images } = isObject(head) ? head : {};
  const inside = isObject(payload) ? list(payload.assets) : [];
  return { head, images: [...inside, ...list(images)] };
}

type Raw = Partial<Record<string, unknown>>;

const isObject = (value: unknown): value is Raw => typeof value === 'object' && value !== null;
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const isTime = (value: unknown): value is number => Number.isFinite(value) && Number(value) >= 0;
const isId = (value: unknown): value is string =>
  typeof value === 'string' && /^[\w-]{1,64}$/.test(value);
const isHash = (value: unknown): value is Tombstone['hash'] & `sha256:${string}` =>
  typeof value === 'string' && /^sha256:[0-9a-f]{64}$/.test(value);

export interface ParsedDocument {
  doc: MarkdownDocument;
  /** El texto no coincide con su hash. */
  damaged: boolean;
}

/** Sin `baseRevision` ni `baseHash`: valían para la carpeta de Drive de cuando se hizo el backup. */
async function parseDocument(raw: unknown): Promise<ParsedDocument | null> {
  if (!isObject(raw) || !isId(raw.id) || typeof raw.contenido !== 'string') return null;
  const now = Date.now();
  const contentHash = await sha256(raw.contenido);
  const doc: MarkdownDocument = {
    id: raw.id,
    nombre: typeof raw.nombre === 'string' ? raw.nombre : '',
    contenido: raw.contenido,
    temaId: isId(raw.temaId) ? raw.temaId : 'things',
    carpeta: typeof raw.carpeta === 'string' ? raw.carpeta : '',
    etiquetas: list(raw.etiquetas).filter((tag) => typeof tag === 'string'),
    favorito: raw.favorito === true,
    enPapelera: raw.enPapelera === true,
    ...(raw.enPapelera === true && isTime(raw.deletedAt) ? { deletedAt: raw.deletedAt } : {}),
    contentHash,
    ...(isObject(raw.frontmatter) ? { frontmatter: raw.frontmatter } : {}),
    creado: isTime(raw.creado) ? raw.creado : now,
    modificado: isTime(raw.modificado) ? raw.modificado : now,
  };
  return { doc, damaged: raw.contentHash !== contentHash };
}

function parseTombstone(raw: unknown): Tombstone | null {
  if (!isObject(raw) || !isId(raw.docId) || !Number.isInteger(raw.revision)) return null;
  if (raw.hash !== '' && !isHash(raw.hash)) return null;
  return {
    docId: raw.docId,
    revision: Number(raw.revision),
    hash: raw.hash,
    purgedAt: isTime(raw.purgedAt) ? raw.purgedAt : Date.now(),
  };
}

async function parseAsset(raw: unknown): Promise<Asset | null> {
  if (!isObject(raw) || !isId(raw.id) || typeof raw.base64 !== 'string') return null;
  if (typeof raw.mimeType !== 'string' || !isSupportedImage(raw.mimeType)) return null;
  if (raw.base64.length > MAX_ASSET_BYTES * 1.4) return null;
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = fromBase64(raw.base64);
  } catch {
    return null;
  }
  const hash = await sha256(bytes.buffer);
  if (hash !== raw.hash) return null;
  return {
    id: raw.id,
    nombre: typeof raw.nombre === 'string' ? raw.nombre : '',
    mimeType: raw.mimeType,
    size: bytes.length,
    hash,
    data: new Blob([bytes], { type: raw.mimeType }),
    creado: isTime(raw.creado) ? raw.creado : Date.now(),
  };
}

/** Los de serie no se guardan: uno con su `id` lo suplantaría. */
function parseStoredTheme(raw: unknown): DocumentTheme | null {
  if (!isObject(raw) || !isId(raw.id) || Object.hasOwn(PRESET_NAMES, raw.id)) return null;
  const fields = parseTheme(raw);
  return 'error' in fields ? null : { ...fields, id: raw.id };
}

export function driveBackup(raw: unknown): DriveBackup | null {
  const { clientId, folderName, autoSync } = parseSettings(raw);
  return clientId ? { clientId, folderName, autoSync } : null;
}

export interface ParsedBackup {
  createdAt: string;
  /** false si el archivo ha cambiado desde que se creó. */
  intact: boolean;
  documents: ParsedDocument[];
  tombstones: Tombstone[];
  assets: Asset[];
  themes: DocumentTheme[];
  settings: Settings | null;
  /** Elementos que faltan o no son válidos. */
  unreadable: number;
}

export type BackupError = 'not-a-backup' | 'newer-version';

/** null en las que faltan o no coinciden con su hash. */
async function readAssets(
  entries: unknown[],
  images: Images,
): Promise<(Asset | null)[]> {
  const known = new Map(entries.map((entry) => [isObject(entry) ? entry.id : null, entry]));
  const assets = new Map<unknown, Asset>();
  for await (const image of images) {
    const entry = isObject(image) ? known.get(image.id) : null;
    const asset = isObject(image) && isObject(entry) ? await parseAsset({ ...image, ...entry }) : null;
    if (asset) assets.set(asset.id, asset);
  }
  return entries.map((entry) => (isObject(entry) && assets.get(entry.id)) || null);
}

/** Lee un archivo que puede venir de cualquier parte: valida cada campo. */
export async function parseBackup(file: Blob): Promise<ParsedBackup | BackupError> {
  const { head, images } = await openBackup(file);
  if (!isObject(head) || head.type !== TYPE || !isObject(head.payload)) return 'not-a-backup';
  if (Number(head.schemaVersion) > VERSION) return 'newer-version';
  const { payload } = head;
  const documents = await Promise.all(list(payload.documents).map(parseDocument));
  const assets = await readAssets(list(payload.assets), images);
  const tombstones = list(payload.tombstones).map(parseTombstone);
  const themes = list(payload.themes).map(parseStoredTheme);
  const all = [...documents, ...assets, ...tombstones, ...themes];
  return {
    createdAt: typeof head.createdAt === 'string' ? head.createdAt : '',
    intact:
      !assets.includes(null) && head.checksum === (await sha256(JSON.stringify(payload))),
    documents: documents.filter((entry) => entry !== null),
    assets: assets.filter((entry) => entry !== null),
    tombstones: tombstones.filter((entry) => entry !== null),
    themes: themes.filter((entry) => entry !== null),
    settings: isObject(payload.settings)
      ? {
          preferences: parsePreferences(
            JSON.stringify(payload.settings.preferences ?? {}),
            navigator.language,
          ),
          reminder: parseReminder(payload.settings.reminder),
          drive: driveBackup(payload.settings.drive),
        }
      : null,
    unreadable: all.filter((entry) => entry === null).length,
  };
}
