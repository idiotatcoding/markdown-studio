import type { Sha256, Timestamp } from './common';
import type { DocumentId, MarkdownDocument } from './document';

export interface DriveSettings {
  enabled: boolean;
  clientId: string;
  folderName: string;
  autoSync: boolean;
  lastSyncAt?: Timestamp;
}

export type SyncStatus =
  | { kind: 'disconnected' }
  | { kind: 'idle' }
  | { kind: 'syncing'; done: number; total: number }
  /** El token caducó: autoSync queda en pausa hasta reconectar. */
  | { kind: 'paused'; reason: 'token-expired' | 'offline' }
  | { kind: 'error'; message: string };

/** Metadatos serializados en `description` de cada archivo de Drive. */
export type RemoteMetadata = Pick<
  MarkdownDocument,
  | 'nombre'
  | 'temaId'
  | 'carpeta'
  | 'etiquetas'
  | 'favorito'
  | 'enPapelera'
  | 'deletedAt'
  | 'creado'
  | 'modificado'
> & { contentHash: Sha256 };

export type ConflictResolution = 'keep-local' | 'keep-remote' | 'duplicate';

export interface SyncConflict {
  docId: DocumentId;
  local: MarkdownDocument;
  remote: RemoteMetadata & { contenido: string; revision: number };
}
