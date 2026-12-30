import { parsePreferences } from '../state/preferences';
import { fromBase64, toBase64 } from '../storage/base64';
import { sha256 } from '../storage/hash';
import {
  type Asset,
  type BackupReminderSettings,
  type CardProgress,
  type DeckProgress,
  type DocumentTheme,
  type MarkdownDocument,
  type DriveSettings,
  type Preferences,
  type Snapshot,
  type SnapshotReason,
  type Tombstone,
} from '../types';
import { isSupportedImage, MAX_ASSET_BYTES } from '../storage/assets';
import { parseTheme } from '../themes/format';
import { parseSettings } from '../sync/state';
import { DEFAULT_THEME } from '../documents/model';
import { isReservedId } from '../themes/library';
import { parseReminder } from './reminder';

const TYPE = 'markdown-studio-backup';
/** La 1 llevaba cada imagen dentro de `payload.assets`. Se sigue leyendo. */
const VERSION = 2;
/** Fin de la primera línea. Después va una imagen o una versión por línea. */
const CONTENTS = '"contents":[';
const CHUNK = 8 * 1024 * 1024;

/** Lo que hay que escribir para volver a conectar. No activa nada ni lleva permisos. */
export type DriveBackup = Pick<DriveSettings, 'clientId' | 'folderName' | 'autoSync'>;

interface Settings {
  preferences: Preferences;
  reminder: BackupReminderSettings;
  /** null si no se había configurado. */
  drive: DriveBackup | null;
}

interface Deck {
  docId: string;
  progress: DeckProgress;
}

interface Payload {
  documents: MarkdownDocument[];
  tombstones: Tombstone[];
  /** Los datos van aparte, en `contents`; `hash` permite comprobarlos. */
  assets: Omit<Asset, 'data'>[];
  /** Historial, si se ha pedido. El texto también va aparte. */
  snapshots?: Omit<Snapshot, 'contenido'>[];
  themes: DocumentTheme[];
  /** Lo que se sabe de las tarjetas de cada documento. Los backups anteriores no lo llevan. */
  cards?: Deck[];
  settings: Settings;
}

export interface VaultContents extends Omit<Payload, 'assets' | 'snapshots'> {
  assets: Asset[];
  snapshots?: Snapshot[];
}

const describeAsset = ({ id, nombre, mimeType, size, hash, creado }: Asset) => ({
  id,
  nombre,
  mimeType,
  size,
  hash,
  creado,
});

const describeSnapshot = ({ id, docId, contentHash, reason, creado }: Snapshot) => ({
  id,
  docId,
  contentHash,
  reason,
  creado,
});

/**
 * JSON con una suma SHA-256 de `payload` tal como lo escribe `JSON.stringify`. Se monta por partes:
 * con muchas imágenes no cabe en un solo texto.
 */
export async function serializeBackup({
  assets,
  snapshots,
  ...vault
}: VaultContents): Promise<Blob> {
  const payload: Payload = {
    ...vault,
    assets: assets.map(describeAsset),
    ...(snapshots && { snapshots: snapshots.map(describeSnapshot) }),
  };
  const text = JSON.stringify(payload);
  const header = {
    type: TYPE,
    schemaVersion: VERSION,
    createdAt: new Date().toISOString(),
    checksum: await sha256(text),
  };
  const parts: BlobPart[] = [`${JSON.stringify(header).slice(0, -1)},"payload":${text},${CONTENTS}`];
  // De una en una: así solo hay una imagen en memoria.
  let comma = '';
  for (const { id, data } of assets) {
    parts.push(new Blob([`${comma}\n{"id":"${id}","base64":"`, await toBase64(data), '"}']));
    comma = ',';
  }
  for (const { id, contenido } of snapshots ?? []) {
    parts.push(new Blob([`${comma}\n${JSON.stringify({ id, contenido })}`]));
    comma = ',';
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

type Contents = Iterable<unknown> | AsyncIterable<unknown>;

/** Lo que va en la primera línea y lo demás, que se lee según se pide. */
async function openBackup(file: Blob): Promise<{ head: unknown; contents: Contents }> {
  const lines = readLines(file);
  const first = await lines.next();
  if (!first.done && first.value.endsWith(CONTENTS)) {
    return { head: parseJson(`${first.value}]}`), contents: parseLines(lines) };
  }
  // De la versión 1, o cambiado por otro programa.
  const head = parseJson(await file.text());
  const { payload, contents } = isObject(head) ? head : {};
  const inside = isObject(payload) ? list(payload.assets) : [];
  return { head, contents: [...inside, ...list(contents)] };
}

type Raw = Partial<Record<string, unknown>>;

const isObject = (value: unknown): value is Raw => typeof value === 'object' && value !== null;
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const isTime = (value: unknown): value is number => Number.isFinite(value) && Number(value) >= 0;
const isId = (value: unknown): value is string =>
  typeof value === 'string' && /^[\w-]{1,64}$/.test(value);
const isHash = (value: unknown): value is Tombstone['hash'] & `sha256:${string}` =>
  typeof value === 'string' && /^sha256:[0-9a-f]{64}$/.test(value);

interface ParsedDocument {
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
    temaId: isId(raw.temaId) ? raw.temaId : DEFAULT_THEME,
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

const REASONS: readonly SnapshotReason[] = [
  'manual',
  'before-sync',
  'before-replace',
  'before-rename',
  'before-restore',
  'large-change',
];

async function parseSnapshot(raw: Raw): Promise<Snapshot | null> {
  const { id, docId, contenido, creado } = raw;
  const reason = REASONS.find((known) => known === raw.reason);
  if (!isId(id) || !isId(docId) || typeof contenido !== 'string') return null;
  if (!reason || !isTime(creado)) return null;
  const contentHash = await sha256(contenido);
  return contentHash === raw.contentHash ? { id, docId, contenido, contentHash, reason, creado } : null;
}

/** Los de serie no se guardan: uno con su `id` lo suplantaría. */
function parseStoredTheme(raw: unknown): DocumentTheme | null {
  if (!isObject(raw) || !isId(raw.id) || isReservedId(raw.id)) return null;
  const fields = parseTheme(raw);
  return 'error' in fields ? null : { ...fields, id: raw.id };
}

const isProgress = (raw: unknown): raw is CardProgress =>
  isObject(raw) && Number.isInteger(raw.step) && Number(raw.step) >= 0 && isTime(raw.due) && isTime(raw.last);

function parseDeck(raw: unknown): Deck | null {
  if (!isObject(raw) || !isId(raw.docId) || !isObject(raw.progress)) return null;
  const progress: DeckProgress = {};
  for (const [key, card] of Object.entries(raw.progress)) {
    if (!isHash(key) || !isProgress(card)) continue;
    const { step, due, last } = card;
    progress[key] = { step, due, last };
  }
  return { docId: raw.docId, progress };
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
  snapshots: Snapshot[];
  themes: DocumentTheme[];
  cards: Deck[];
  settings: Settings | null;
  /** Elementos que faltan o no son válidos. */
  unreadable: number;
}

export type BackupError = 'not-a-backup' | 'newer-version';

/** null en lo que falta o no coincide con su hash. */
async function readContents(
  payload: Raw,
  contents: Contents,
): Promise<{ assets: (Asset | null)[]; snapshots: (Snapshot | null)[] }> {
  const idOf = (entry: unknown) => (isObject(entry) ? entry.id : null);
  const lists = [list(payload.assets), list(payload.snapshots)] as const;
  const [assetsById, snapshotsById] = lists.map((entries) => new Map(entries.map((e) => [idOf(e), e])));
  const assets = new Map<unknown, Asset>();
  const snapshots = new Map<unknown, Snapshot>();
  for await (const content of contents) {
    if (!isObject(content)) continue;
    const isImage = typeof content.base64 === 'string';
    const entry = (isImage ? assetsById : snapshotsById)?.get(content.id);
    if (!isObject(entry)) continue;
    const whole = { ...content, ...entry };
    const asset = isImage ? await parseAsset(whole) : null;
    const snapshot = isImage ? null : await parseSnapshot(whole);
    if (asset) assets.set(asset.id, asset);
    if (snapshot) snapshots.set(snapshot.id, snapshot);
  }
  return {
    assets: lists[0].map((entry) => assets.get(idOf(entry)) ?? null),
    snapshots: lists[1].map((entry) => snapshots.get(idOf(entry)) ?? null),
  };
}

/** Lee un archivo que puede venir de cualquier parte: valida cada campo. */
export async function parseBackup(file: Blob): Promise<ParsedBackup | BackupError> {
  const { head, contents } = await openBackup(file);
  if (!isObject(head) || head.type !== TYPE || !isObject(head.payload)) return 'not-a-backup';
  if (Number(head.schemaVersion) > VERSION) return 'newer-version';
  const { payload } = head;
  const documents = await Promise.all(list(payload.documents).map(parseDocument));
  const { assets, snapshots } = await readContents(payload, contents);
  const tombstones = list(payload.tombstones).map(parseTombstone);
  const themes = list(payload.themes).map(parseStoredTheme);
  const cards = list(payload.cards).map(parseDeck);
  const all = [...documents, ...assets, ...snapshots, ...tombstones, ...themes, ...cards];
  return {
    createdAt: typeof head.createdAt === 'string' ? head.createdAt : '',
    intact:
      !assets.includes(null) &&
      !snapshots.includes(null) &&
      head.checksum === (await sha256(JSON.stringify(payload))),
    documents: documents.filter((entry) => entry !== null),
    assets: assets.filter((entry) => entry !== null),
    snapshots: snapshots.filter((entry) => entry !== null),
    tombstones: tombstones.filter((entry) => entry !== null),
    themes: themes.filter((entry) => entry !== null),
    cards: cards.filter((entry) => entry !== null),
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
