import type { DocumentId } from '../types';
import { updateLibrary } from './library';
import { getDocument } from './repository';

const CHANNEL = 'markdown-studio';

type Message = { kind: 'documents'; ids: DocumentId[] } | { kind: 'backup' | 'sync' };

const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);

type DocumentsListener = (ids: readonly DocumentId[]) => Promise<void>;
const documentListeners = new Set<DocumentsListener>();
const backupListeners = new Set<() => void>();
const syncListeners = new Set<() => void>();

export const onDocumentsChanged = (listener: DocumentsListener) => documentListeners.add(listener);

export function onBackupChanged(listener: () => void): () => void {
  backupListeners.add(listener);
  return () => backupListeners.delete(listener);
}

let queue = Promise.resolve();

/** En cola: dos lecturas a la vez podrían aplicarse en el orden contrario. */
function refresh(ids: DocumentId[]): Promise<void> {
  queue = queue
    .then(async () => {
      const found = await Promise.all(ids.map(getDocument));
      await updateLibrary(
        ids,
        found.filter((doc) => doc !== undefined),
      );
      for (const listener of documentListeners) await listener(ids);
    })
    // Sin lectura no hay nada que reflejar: los datos guardados no han cambiado.
    .catch(() => undefined);
  return queue;
}

/** Tras escribir documentos: actualiza esta pestaña y avisa a las demás. */
export function announceDocuments(ids: DocumentId[]): Promise<void> {
  if (ids.length === 0) return Promise.resolve();
  channel?.postMessage({ kind: 'documents', ids } satisfies Message);
  return refresh(ids);
}

/** Ha cambiado el recordatorio o lo que está respaldado. */
export function announceBackup(): void {
  channel?.postMessage({ kind: 'backup' } satisfies Message);
  backupListeners.forEach((listener) => {
    listener();
  });
}

/** Han cambiado los ajustes de Drive o los conflictos. Esta pestaña ya lo sabe. */
export function announceSync(): void {
  channel?.postMessage({ kind: 'sync' } satisfies Message);
}

export const onSyncChanged = (listener: () => void) => syncListeners.add(listener);

channel?.addEventListener('message', ({ data }: MessageEvent<Message>) => {
  if (data.kind === 'documents') void refresh(data.ids);
  else {
    (data.kind === 'sync' ? syncListeners : backupListeners).forEach((listener) => {
      listener();
    });
  }
});

/** Por si se perdió algún aviso mientras la pestaña estaba congelada. */
export const refreshDocuments = refresh;
