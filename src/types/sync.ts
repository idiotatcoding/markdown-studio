import type { Sha256, Timestamp } from './common';
import type { DocumentId, MarkdownDocument, SyncedData } from './document';

export interface DriveSettings {
  enabled: boolean;
  clientId: string;
  folderName: string;
  autoSync: boolean;
  lastSyncAt?: Timestamp;
}

/** Cuenta y carpeta a las que se refieren `baseRevision` y `baseHash` de los documentos. */
export interface DriveLink {
  /** Identificador opaco de Drive (`permissionId`), no la dirección de correo. */
  account: string;
  folderId: string;
}

export type SyncFailure = 'network' | 'quota' | 'denied' | 'unexpected';

export type SyncStatus =
  | { kind: 'disconnected' }
  | { kind: 'idle' }
  | { kind: 'syncing'; done: number; total: number }
  /** El token caducó: autoSync queda en pausa hasta reconectar. */
  | { kind: 'paused'; reason: 'token-expired' | 'offline' }
  /** `failed`: documentos, imágenes y temas que no se han podido sincronizar; el resto sí. */
  | { kind: 'error'; reason: SyncFailure; failed?: number };

/** Metadatos serializados en `description` de cada `<docId>.md` de Drive. */
export type RemoteMetadata = SyncedData &
  Pick<MarkdownDocument, 'creado' | 'modificado'> & { contentHash: Sha256; revision: number };

/** Una versión concreta de un documento en Drive. */
export interface RemoteDocument {
  docId: DocumentId;
  fileId: string;
  meta: RemoteMetadata;
}

export type ConflictResolution = 'keep-local' | 'keep-remote' | 'duplicate';

/**
 * `version`: el texto cambió aquí y en Drive. `deletion`: hay una lápida, pero Drive tiene versiones
 * que no cubre. Un documento de este dispositivo con lápida es siempre un conflicto de borrado, esté
 * o no en esta lista.
 */
export type SyncConflict =
  | { kind: 'version'; docId: DocumentId; remote: RemoteDocument; contenido: string }
  | { kind: 'deletion'; docId: DocumentId; remotes: RemoteDocument[] };
