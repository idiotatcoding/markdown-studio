import {
  type DBSchema,
  type IDBPDatabase,
  type IDBPTransaction,
  openDB,
  type StoreNames,
} from 'idb';
import type { PendingChange, StorageSchema } from '../types';

/** La versión 1 solo tenía `assets`. */
const DATABASE_VERSION = 2;

interface Schema extends DBSchema {
  docs: StorageSchema['docs'];
  themes: StorageSchema['themes'];
  assets: StorageSchema['assets'];
  snapshots: StorageSchema['snapshots'];
  tombstones: StorageSchema['tombstones'];
  meta: StorageSchema['meta'];
}

export type Database = IDBPDatabase<Schema>;
type Mode = 'readonly' | 'readwrite';
type Transaction<M extends Mode> = IDBPTransaction<Schema, StoreNames<Schema>[], M>;
export type ReadTx = Transaction<'readonly'>;
export type WriteTx = Transaction<'readwrite'>;

const STORES: StoreNames<Schema>[] = ['docs', 'themes', 'assets', 'snapshots', 'tombstones', 'meta'];

let database: Promise<Database> | null = null;

export function openDatabase(): Promise<Database> {
  database ??= openDB<Schema>('markdown-studio', DATABASE_VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) db.createObjectStore('assets', { keyPath: 'id' });
      if (oldVersion < 2) {
        db.createObjectStore('docs', { keyPath: 'id' }).createIndex('modificado', 'modificado');
        db.createObjectStore('themes', { keyPath: 'id' });
        db.createObjectStore('snapshots', { keyPath: 'id' }).createIndex('docId', 'docId');
        db.createObjectStore('tombstones', { keyPath: ['docId', 'revision', 'hash'] });
        db.createObjectStore('meta', { keyPath: 'key' });
      }
    },
    blocking(_current, _blocked, event) {
      // Otra pestaña necesita migrar: se cierra aquí y se reabre en el siguiente uso.
      (event.target as IDBDatabase).close();
      database = null;
    },
    terminated() {
      database = null;
    },
  }).catch((error: unknown) => {
    database = null;
    throw error;
  });
  return database;
}

/** Lectura coherente de todos los almacenes. */
export async function read<T>(work: (tx: ReadTx) => Promise<T>): Promise<T> {
  return work((await openDatabase()).transaction(STORES, 'readonly'));
}

/**
 * Todo o nada: si `work` falla, no se escribe nada. Dentro solo se puede esperar a IndexedDB; un
 * hash, por ejemplo, se calcula antes, porque la transacción se cerraría.
 */
export async function write<T>(work: (tx: WriteTx) => Promise<T>): Promise<T> {
  const tx = (await openDatabase()).transaction(STORES, 'readwrite', { durability: 'strict' });
  try {
    const result = await work(tx);
    await tx.done;
    return result;
  } catch (error) {
    const reason = tx.error ?? error;
    tx.done.catch(() => undefined);
    try {
      tx.abort();
    } catch {
      // Ya se había cancelado sola, por ejemplo al agotarse la cuota.
    }
    throw reason;
  }
}

export const isQuotaError = (error: unknown): boolean =>
  error instanceof DOMException && error.name === 'QuotaExceededError';

type PendingKey = `doc:${string}` | `asset:${string}` | `theme:${string}`;
export const PENDING_PREFIX = 'pending:';
export const pendingRange = () => IDBKeyRange.bound(PENDING_PREFIX, `${PENDING_PREFIX}\uffff`);

/** Anota un cambio sin respaldar, para el recordatorio de backup. */
export async function markPending(tx: WriteTx, item: PendingKey): Promise<void> {
  const meta = tx.objectStore('meta');
  const key = PENDING_PREFIX + item;
  const last = Date.now();
  const known = (await meta.get(key))?.value as PendingChange | undefined;
  await meta.put({ key, value: { since: known?.since ?? last, last } satisfies PendingChange });
}

export async function clearPending(tx: WriteTx, item: PendingKey): Promise<void> {
  await tx.objectStore('meta').delete(PENDING_PREFIX + item);
}

/** Una sola pestaña a la vez. Sin Web Locks se ejecuta sin más: cada escritura ya es atómica. */
export async function withVaultLock<T>(work: () => Promise<T>): Promise<T> {
  const locks = (navigator as { locks?: LockManager }).locks;
  if (!locks) return work();
  return locks.request('markdown-studio:vault', work);
}
