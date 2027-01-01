import type { ImportReport } from '../documents/importFiles';
import type { SharedDocument } from '../share/link';
import type { DocumentId, ReviewTarget } from '../types';
import { createStore } from './store';

export type PageDialog =
  | 'settings'
  | 'accessibility'
  | 'about'
  | 'search'
  | 'backup'
  | 'diagnostics'
  | 'themes'
  | 'export'
  | 'commands'
  | 'documents'
  | 'headings'
  | 'templates'
  | 'backlinks'
  | 'cheatSheet'
  | 'present'
  | 'review'
  | 'cover'
  | 'today'
  | 'exam'
  | 'link';
export type DocumentDialog =
  | 'rename'
  | 'move'
  | 'tags'
  | 'history'
  | 'purge'
  | 'acceptDeletion'
  | 'conflict';

export type DialogRequest =
  | { name: PageDialog }
  | { name: DocumentDialog; docId: DocumentId }
  | { name: 'moveSelected'; docIds: readonly DocumentId[] }
  | { name: 'renameFolder'; folder: string }
  | { name: 'emptyTrash' }
  | { name: 'reviewCards'; target: ReviewTarget }
  | { name: 'createLinked'; target: string }
  | { name: 'deleteTheme'; themeId: string }
  | { name: 'importReport'; report: ImportReport }
  /** null: el enlace estaba incompleto. */
  | { name: 'received'; shared: SharedDocument | null; copy?: DocumentId | undefined };

/** Ventana abierta. Se puede pedir desde cualquier parte, también con un atajo. */
export const dialog = createStore<DialogRequest | null>(null);

export const openDialog = (request: DialogRequest): void => {
  dialog.set(request);
};

export const closeDialog = (): void => {
  dialog.set(null);
};
