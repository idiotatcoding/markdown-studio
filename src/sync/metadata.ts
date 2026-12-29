import { cleanFolder, cleanName, cleanTags, DEFAULT_THEME } from '../documents/model';
import type { Version } from '../documents/repository';
import type { DocumentId, MarkdownDocument, RemoteMetadata, Sha256, SyncedData, Tombstone } from '../types';

export const documentFile = (id: DocumentId) => `${id}.md`;
export const tombstoneFile = (id: DocumentId) => `${id}.deleted`;

/** Documento al que se refiere un archivo de la carpeta, o null si no es de la aplicación. */
export function parseName(name: string): { docId: DocumentId; kind: 'document' | 'tombstone' } | null {
  const match = /^([\w-]{1,100})\.(md|deleted)$/.exec(name);
  if (!match?.[1]) return null;
  return { docId: match[1], kind: match[2] === 'md' ? 'document' : 'tombstone' };
}

export const dataOf = (doc: SyncedData): SyncedData => ({
  nombre: doc.nombre,
  temaId: doc.temaId,
  carpeta: doc.carpeta,
  etiquetas: doc.etiquetas,
  favorito: doc.favorito,
  enPapelera: doc.enPapelera,
  ...(doc.enPapelera && doc.deletedAt !== undefined ? { deletedAt: doc.deletedAt } : {}),
});

export const metadataOf = (doc: MarkdownDocument, revision: number): RemoteMetadata => ({
  ...dataOf(doc),
  creado: doc.creado,
  modificado: doc.modificado,
  contentHash: doc.contentHash,
  revision,
});

export const serializeMetadata = (meta: RemoteMetadata): string => JSON.stringify(meta);
export const serializeTombstone = (tombstone: Tombstone): string => JSON.stringify(tombstone);

type Raw = Partial<Record<string, unknown>>;

export function parseObject(text: string): Raw {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null ? value : {};
  } catch {
    return {};
  }
}

export const isHash = (value: unknown): value is Sha256 =>
  typeof value === 'string' && /^sha256:[0-9a-f]{64}$/.test(value);
export const isRevision = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) >= 0;
export const isTime = (value: unknown): value is number => Number.isFinite(value) && Number(value) >= 0;

/** Cualquiera puede cambiar la descripción desde Drive: se valida cada campo. */
export function parseMetadata(description: string): RemoteMetadata | null {
  const raw = parseObject(description);
  if (!isRevision(raw.revision) || raw.revision === 0 || !isHash(raw.contentHash)) return null;
  const nombre = typeof raw.nombre === 'string' ? cleanName(raw.nombre) : '';
  if (!nombre) return null;
  const tags = Array.isArray(raw.etiquetas) ? raw.etiquetas : [];
  const modificado = isTime(raw.modificado) ? raw.modificado : Date.now();
  return {
    nombre,
    temaId:
      typeof raw.temaId === 'string' && /^[\w-]{1,100}$/.test(raw.temaId) ? raw.temaId : DEFAULT_THEME,
    carpeta: typeof raw.carpeta === 'string' ? cleanFolder(raw.carpeta) : '',
    etiquetas: cleanTags(tags.filter((tag) => typeof tag === 'string')),
    favorito: raw.favorito === true,
    enPapelera: raw.enPapelera === true,
    ...(raw.enPapelera === true && isTime(raw.deletedAt) ? { deletedAt: raw.deletedAt } : {}),
    creado: isTime(raw.creado) ? raw.creado : modificado,
    modificado,
    contentHash: raw.contentHash,
    revision: raw.revision,
  };
}

/**
 * Si sus datos no se entienden, la lápida existe pero no cubre ninguna versión sincronizada: el
 * documento queda en conflicto y decide la persona.
 */
export function parseTombstone(docId: DocumentId, description: string): Tombstone {
  const raw = parseObject(description);
  const purgedAt = isTime(raw.purgedAt) ? raw.purgedAt : Date.now();
  const valid = raw.docId === docId && isRevision(raw.revision) && (raw.hash === '' || isHash(raw.hash));
  return valid
    ? { docId, revision: raw.revision as number, hash: raw.hash as Tombstone['hash'], purgedAt }
    : { docId, revision: 0, hash: '', purgedAt };
}

export const tombstoneKey = ({ docId, revision, hash }: Tombstone): string =>
  `${docId}/${revision}/${hash}`;

/** ¿Se borró esta versión, o una posterior a ella? */
export const covers = (tombstone: Version, version: Version): boolean =>
  version.revision < tombstone.revision ||
  (version.revision === tombstone.revision && version.hash === tombstone.hash);
