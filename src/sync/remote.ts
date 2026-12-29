import type { SyncFailure } from '../types';

/** Archivo de la carpeta de Drive. */
export interface RemoteFile {
  id: string;
  name: string;
  description: string;
  /** SHA-256 del contenido en hexadecimal. Drive no siempre lo da. */
  sha256?: string;
  createdTime: string;
}

/** Un texto es Markdown. Un `Blob` dice en `type` qué es. */
export type Content = string | Blob;

/** Lo que la sincronización necesita de Drive. Las pruebas usan una carpeta en memoria. */
export interface Remote {
  /** Todos los archivos que no están en la papelera. Falla si la lista no llega completa. */
  list: () => Promise<RemoteFile[]>;
  /** null si ya no está o está en la papelera. */
  get: (id: string) => Promise<RemoteFile | null>;
  download: (id: string) => Promise<string>;
  downloadBytes: (id: string, size: number) => Promise<ArrayBuffer>;
  create: (name: string, description: string, content: Content) => Promise<RemoteFile>;
  update: (id: string, description: string, content: Content) => Promise<RemoteFile>;
  /** A la papelera de Drive, que lo guarda 30 días. */
  trash: (id: string) => Promise<void>;
}

/** `token`: hay que volver a conectar. `missing`: el archivo no está. */
export type SyncErrorKind = SyncFailure | 'token' | 'offline' | 'missing';

export class SyncError extends Error {
  override name = 'SyncError';
  constructor(readonly kind: SyncErrorKind) {
    super(kind);
  }
}

/** Con estos fallos no tiene sentido seguir con los demás documentos. */
export const isFatal = (error: unknown): boolean =>
  (error instanceof SyncError && error.kind !== 'missing' && error.kind !== 'unexpected') ||
  (error instanceof DOMException && error.name === 'AbortError');
