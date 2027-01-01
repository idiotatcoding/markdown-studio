import type { AppTheme, ListOrder, Locale, Sha256, Timestamp, ViewMode } from './common';
import type { DocumentId, MarkdownDocument, Tombstone } from './document';
import type { DocumentTheme } from './theme';

/** Versión del formato de los datos, también en el backup. La de IndexedDB está en `database.ts`. */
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

/** Safari no guarda un `Blob` en una ventana privada: allí se guardan sus bytes. */
export type StoredAsset = Omit<Asset, 'data'> & { data: Blob | ArrayBuffer };

export type SnapshotReason =
  | 'manual'
  | 'before-sync'
  | 'before-replace'
  | 'before-rename'
  | 'before-restore'
  | 'large-change';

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
export type PanelTab = 'outline' | 'cheatSheet';

export interface Preferences {
  theme: AppTheme;
  locale: Locale;
  viewMode: ViewMode;
  sidebarOpen: boolean;
  /** Panel lateral, con el índice y los enlaces entrantes o con la chuleta. */
  panelOpen: boolean;
  panelTab: PanelTab;
  focusMode: boolean;
  typewriterMode: boolean;
  /** Corrector ortográfico y autocorrección del navegador en el editor. */
  spellcheck: boolean;
  /** Mostrar el formato en el editor y ocultar las marcas de Markdown. */
  formatted: boolean;
  /** Tamaño del texto del documento, en tanto por ciento del que pide su tema. */
  textSize: number;
  /** Ancho del editor en la vista dividida, en tanto por ciento. */
  split: number;
  /** Orden de la lista de documentos. */
  order: ListOrder;
  /** Ver las carpetas como un árbol. */
  folderTree: boolean;
  /** Rutas de las carpetas plegadas. */
  closedFolders: readonly string[];
}

/** Lo que se sabe de una tarjeta de repaso. */
export interface CardProgress {
  /** Veces seguidas que se ha sabido, cada una en su día. */
  step: number;
  /** Desde cuándo vuelve a tocar. */
  due: Timestamp;
  last: Timestamp;
}

/** Por la suma SHA-256 de cada pregunta: la respuesta se puede corregir sin empezar de nuevo. */
export type DeckProgress = Record<string, CardProgress>;

/** Un repaso de varios documentos: las que tocan hoy o las que no se han empezado. */
export interface ReviewTarget {
  docIds: readonly DocumentId[];
  only: 'due' | 'new';
}

interface MetaRecord {
  key: string;
  value: unknown;
}

/** Almacenes de IndexedDB: nombre, clave y valor. */
export interface StorageSchema {
  docs: { key: DocumentId; value: MarkdownDocument; indexes: { modificado: Timestamp } };
  themes: { key: string; value: DocumentTheme };
  assets: { key: string; value: StoredAsset };
  snapshots: { key: string; value: Snapshot; indexes: { docId: DocumentId } };
  /** Un documento puede tener varias: la clave son sus tres datos. */
  tombstones: { key: [DocumentId, number, string]; value: Tombstone };
  meta: { key: string; value: MetaRecord };
}

/** Primer y último cambio de un documento o imagen que aún no está en un backup. */
export interface PendingChange {
  since: Timestamp;
  last: Timestamp;
}

/**
 * `memory`: el navegador no permite guardar y el texto solo está en la pestaña.
 * `read-only`: se agotó la cuota y solo se permite descargar.
 */
export type SaveState =
  { kind: 'memory' } | { kind: 'saved'; at: Timestamp } | { kind: 'read-only' } | { kind: 'error' };
