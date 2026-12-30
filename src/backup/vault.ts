import { announceBackup } from '../documents/changes';
import { cardsKey, getAllDocuments } from '../documents/repository';
import { flush } from '../documents/session';
import { getPreferences } from '../state/preferences';
import { fromStored } from '../storage/assets';
import { pendingRange, read, write } from '../storage/database';
import { SETTINGS_KEY } from '../sync/state';
import type { DeckProgress, PendingChange, Timestamp } from '../types';
import { downloadBlob } from '../ui/download';
import { driveBackup, serializeBackup } from './format';
import { parseReminder } from './reminder';

const LAST_BACKUP = 'last-backup';
const OPTIONS = 'backup-options';

/** Todos los documentos, también los de la papelera. */
export async function createBackup({ history = false } = {}): Promise<{ file: Blob; at: Timestamp }> {
  await flush();
  const { at, reminder, drive, decks, ...stored } = await read(async (tx) => {
    const at = Date.now();
    const [documents, tombstones, assets, themes, reminder, drive, decks, snapshots] = await Promise.all([
      tx.objectStore('docs').getAll(),
      tx.objectStore('tombstones').getAll(),
      tx.objectStore('assets').getAll(),
      tx.objectStore('themes').getAll(),
      tx.objectStore('meta').get('backup-reminder'),
      tx.objectStore('meta').get(SETTINGS_KEY),
      tx.objectStore('meta').getAll(IDBKeyRange.bound(cardsKey(''), cardsKey('\uffff'))),
      history ? tx.objectStore('snapshots').getAll() : undefined,
    ]);
    const stored = { documents, tombstones, assets, themes, ...(snapshots && { snapshots }) };
    return { at, reminder, drive, decks, ...stored };
  });
  const file = await serializeBackup({
    ...stored,
    assets: stored.assets.map(fromStored),
    cards: decks.map(({ key, value }) => ({
      docId: key.slice(cardsKey('').length),
      progress: value as DeckProgress,
    })),
    settings: {
      preferences: getPreferences(),
      reminder: parseReminder(reminder?.value),
      drive: driveBackup(drive?.value),
    },
  });
  return { file, at };
}

/** Lo cambiado después de leer los datos sigue pendiente. */
export async function markBackedUp(at: Timestamp): Promise<void> {
  await write(async (tx) => {
    const meta = tx.objectStore('meta');
    for (const { key, value } of await meta.getAll(pendingRange())) {
      const { last } = value as PendingChange;
      if (last <= at) await meta.delete(key);
      else await meta.put({ key, value: { since: at, last } satisfies PendingChange });
    }
    await meta.put({ key: LAST_BACKUP, value: at });
  });
  announceBackup();
}

export const getLastBackup = (): Promise<Timestamp | null> =>
  read(async (tx) => {
    const value = (await tx.objectStore('meta').get(LAST_BACKUP))?.value;
    return typeof value === 'number' ? value : null;
  });

const fileName = (at: Timestamp) =>
  `markdown-studio-${new Date(at).toLocaleString('sv').replace(/[ :]/g, '-')}`;

/** Lo elegido la última vez. La contraseña no se guarda. */
export interface BackupOptions {
  history: boolean;
  encrypted: boolean;
}

export const getBackupOptions = (): Promise<BackupOptions> =>
  read(async (tx) => {
    const value = (await tx.objectStore('meta').get(OPTIONS))?.value as
      Partial<BackupOptions> | undefined;
    return { history: value?.history === true, encrypted: value?.encrypted === true };
  });

export async function downloadBackup(history = false, password = ''): Promise<void> {
  const { file, at } = await createBackup({ history });
  if (password) {
    const { encryptBackup } = await import('./encryption');
    downloadBlob(await encryptBackup(file, password), `${fileName(at)}.backup`);
  } else downloadBlob(file, `${fileName(at)}.json`);
  const value: BackupOptions = { history, encrypted: password !== '' };
  await write((tx) => tx.objectStore('meta').put({ key: OPTIONS, value }));
  await markBackedUp(at);
}

/** Todos los documentos fuera de la papelera, para otro programa. No cuenta como backup. */
export async function downloadMarkdownZip(): Promise<void> {
  await flush();
  const { markdownZip } = await import('../export/markdownZip');
  const docs = (await getAllDocuments()).filter(({ enPapelera }) => !enPapelera);
  downloadBlob((await markdownZip(docs)).file, `${fileName(Date.now())}.zip`);
}
