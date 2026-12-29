import type { Sha256, Timestamp } from './common';

export type DocumentId = string;

/**
 * Documento persistido. La semántica del borrado definitivo (tombstones) se decide en la
 * especificación; este contrato recoge solo los campos ya definidos allí.
 */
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
  contentHash: Sha256;
  frontmatter?: Record<string, unknown>;
  creado: Timestamp;
  modificado: Timestamp;
}

export interface DocumentStats {
  words: number;
  characters: number;
  readingMinutes: number;
}
