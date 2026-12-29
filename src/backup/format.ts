import { parsePreferences } from '../state/preferences';
import { toBase64 } from '../storage/base64';
import { sha256 } from '../storage/hash';
import {
  type Asset,
  type BackupReminderSettings,
  type DocumentTheme,
  type MarkdownDocument,
  type DriveSettings,
  type Preferences,
  SCHEMA_VERSION,
  type Tombstone,
} from '../types';
import { isSupportedImage, MAX_ASSET_BYTES } from '../storage/assets';
import { parseTheme } from '../themes/format';
import { parseSettings } from '../sync/state';
import { PRESET_NAMES } from '../themes/library';
import { parseReminder } from './reminder';

const TYPE = 'markdown-studio-backup';

type SerializedAsset = Omit<Asset, 'data'> & { base64: string };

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
  assets: SerializedAsset[];
  themes: DocumentTheme[];
  settings: Settings;
}

export interface VaultContents extends Omit<Payload, 'assets'> {
  assets: Asset[];
}

/** JSON con una suma SHA-256 de `payload` tal como lo escribe `JSON.stringify`. */
export async function serializeBackup(vault: VaultContents): Promise<string> {
  const payload: Payload = {
    ...vault,
    assets: await Promise.all(
      vault.assets.map(async ({ data, ...asset }) => ({ ...asset, base64: await toBase64(data) })),
    ),
  };
  const text = JSON.stringify(payload);
  const header = {
    type: TYPE,
    schemaVersion: SCHEMA_VERSION,
    createdAt: new Date().toISOString(),
    checksum: await sha256(text),
  };
  return `${JSON.stringify(header).slice(0, -1)},"payload":${text}}`;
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
    bytes = Uint8Array.from(atob(raw.base64), (char) => char.charCodeAt(0));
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

/** Lee un archivo que puede venir de cualquier parte: valida cada campo. */
export async function parseBackup(text: string): Promise<ParsedBackup | BackupError> {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return 'not-a-backup';
  }
  if (!isObject(file) || file.type !== TYPE || !isObject(file.payload)) return 'not-a-backup';
  if (Number(file.schemaVersion) > SCHEMA_VERSION) return 'newer-version';
  const { payload } = file;
  const documents = await Promise.all(list(payload.documents).map(parseDocument));
  const assets = await Promise.all(list(payload.assets).map(parseAsset));
  const tombstones = list(payload.tombstones).map(parseTombstone);
  const themes = list(payload.themes).map(parseStoredTheme);
  const all = [...documents, ...assets, ...tombstones, ...themes];
  return {
    createdAt: typeof file.createdAt === 'string' ? file.createdAt : '',
    intact: file.checksum === (await sha256(JSON.stringify(payload))),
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
