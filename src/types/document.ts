import type { Sha256, Timestamp } from './common';

export type DocumentId = string;

/** Datos que viajan con el texto al sincronizar. */
export type SyncedData = Pick<
  MarkdownDocument,
  'nombre' | 'temaId' | 'carpeta' | 'etiquetas' | 'favorito' | 'enPapelera' | 'deletedAt'
>;

/** Documento persistido. El borrado definitivo no se guarda aquí, sino en una lápida (`Tombstone`). */
export interface MarkdownDocument {
  id: DocumentId;
  nombre: string;
  contenido: string;
  temaId: string;
  /** Ruta separada por `/`; cadena vacía para la raíz. */
  carpeta: string;
  etiquetas: string[];
  favorito: boolean;
  enPapelera: boolean;
  deletedAt?: Timestamp;
  /** Revisión remota (entero creciente) sobre la que se hicieron los cambios locales. */
  baseRevision?: number;
  /** `contentHash` de esa revisión. */
  baseHash?: Sha256;
  /** Datos de esa revisión: permiten saber qué ha cambiado aquí y qué en otro dispositivo. */
  baseData?: SyncedData;
  /** Versión que se está subiendo. Si se corta la conexión, puede haber llegado o no. */
  uploading?: { revision: number; hash: Sha256; data: SyncedData };
  contentHash: Sha256;
  frontmatter?: Record<string, unknown>;
  creado: Timestamp;
  modificado: Timestamp;
}

/** Todo menos el texto: es lo que se mantiene en memoria para la lista. */
export type DocumentSummary = Omit<MarkdownDocument, 'contenido'>;

/** Marca de borrado definitivo. No caduca, no se modifica y no se elimina. */
export interface Tombstone {
  docId: DocumentId;
  /** `baseRevision` del documento al borrarlo, o 0 si nunca se sincronizó. */
  revision: number;
  /** `baseHash` del documento al borrarlo, o vacío si nunca se sincronizó. */
  hash: Sha256 | '';
  /** Informativo: ninguna decisión depende del reloj. */
  purgedAt: Timestamp;
}

export interface DocumentStats {
  words: number;
  characters: number;
  readingMinutes: number;
}
