import type { AppTheme, Locale, Sha256, Timestamp, ViewMode } from './common';
import type { DocumentId, MarkdownDocument } from './document';
import type { DocumentTheme } from './theme';

export const SCHEMA_VERSION = 1;

export interface Asset {
  id: string;
  nombre: string;
  mimeType: string;
  size: number;
  hash: Sha256;
  data: Blob;
  creado: Timestamp;
}

export type SnapshotReason = 'manual' | 'before-sync' | 'before-replace' | 'large-change';

export interface Snapshot {
  id: string;
  docId: DocumentId;
  contenido: string;
  contentHash: Sha256;
  reason: SnapshotReason;
  creado: Timestamp;
}

export interface BackupReminderSettings {
  enabled: boolean;
  /** De 1 a 30. */
  intervalDays: number;
  snoozedUntil?: Timestamp;
}

/** Preferencias síncronas, necesarias antes del primer pintado. Viven en localStorage. */
export interface Preferences {
  theme: AppTheme;
  locale: Locale;
  viewMode: ViewMode;
  sidebarOpen: boolean;
  focusMode: boolean;
  typewriterMode: boolean;
}

export interface MetaRecord {
  key: string;
  value: unknown;
}

/** Almacenes de IndexedDB: nombre, clave y valor. */
export interface StorageSchema {
  docs: { key: DocumentId; value: MarkdownDocument };
  themes: { key: string; value: DocumentTheme };
  assets: { key: string; value: Asset };
  snapshots: { key: string; value: Snapshot };
  meta: { key: string; value: MetaRecord };
}

/**
 * `memory`: el texto todavía no tiene copia en el dispositivo.
 * `read-only`: se agotó la cuota y solo se permite descargar.
 */
export type SaveState =
  | { kind: 'memory'; dirty: boolean }
  | { kind: 'saving' }
  | { kind: 'saved'; at: Timestamp }
  | { kind: 'read-only'; reason: 'quota' }
  | { kind: 'error'; message: string };
