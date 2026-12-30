import { clearPending, read, write } from '../storage/database';
import type { StoredAsset, Timestamp } from '../types';

/** Imágenes de Drive que no usa ningún documento, y desde cuándo. */
export const UNUSED_KEY = 'drive-unused-images';

/** Imágenes que ya están en Drive: cuentan como respaldadas. */
export const markAssetsUploaded = (ids: readonly string[]): Promise<void> =>
  write(async (tx) => {
    for (const id of ids) await clearPending(tx, `asset:${id}`);
  });

export const getAssetIds = (): Promise<Set<string>> =>
  read(async (tx) => new Set(await tx.objectStore('assets').getAllKeys()));

/** Una imagen no cambia nunca: si ya está, no hay nada que hacer. */
export const addRemoteAsset = (asset: StoredAsset): Promise<void> =>
  write(async (tx) => {
    const store = tx.objectStore('assets');
    if ((await store.getKey(asset.id)) === undefined) await store.add(asset);
  });

/** Archivos de Drive sin uso y desde cuándo. Devuelve los que llevan así más de `limit`. */
export const trackUnused = (
  fileIds: readonly string[],
  now: Timestamp,
  limit: number,
): Promise<string[]> =>
  write(async (tx) => {
    const meta = tx.objectStore('meta');
    const known = ((await meta.get(UNUSED_KEY))?.value ?? {}) as Record<string, Timestamp>;
    const value = Object.fromEntries(fileIds.map((id) => [id, known[id] ?? now]));
    await meta.put({ key: UNUSED_KEY, value });
    return fileIds.filter((id) => now - (value[id] ?? now) > limit);
  });
