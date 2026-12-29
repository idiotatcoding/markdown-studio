import { announceBackup } from './changes';
import { clearPending, read, type ReadTx, withVaultLock, write, type WriteTx } from '../storage/database';
import type { Timestamp } from '../types';
import { SNAPSHOT_DAYS } from './repository';

const DAY = 24 * 60 * 60 * 1000;
/** Una imagen cortada de un documento puede acabar en otro días después. */
export const UNUSED_DAYS = 30;
const UNUSED = 'unused-assets';
const LAST_RUN = 'last-maintenance';

const REFERENCE = /asset:([\w-]+)/g;

/** Con cursores: todas las versiones a la vez pueden no caber en memoria. */
async function usedAssets(tx: ReadTx | WriteTx): Promise<Set<string>> {
  const used = new Set<string>();
  const collect = (text: string) => {
    for (const [, id] of text.matchAll(REFERENCE)) if (id) used.add(id);
  };
  const store = (tx as ReadTx).objectStore('docs');
  for (let doc = await store.openCursor(); doc; doc = await doc.continue()) {
    collect(doc.value.contenido);
  }
  const snapshots = (tx as ReadTx).objectStore('snapshots');
  for (let item = await snapshots.openCursor(); item; item = await item.continue()) {
    collect(item.value.contenido);
  }
  return used;
}

/**
 * Borra las imágenes que ningún documento ni versión usa desde hace 30 días, y las versiones
 * automáticas antiguas.
 */
export async function cleanUp(now: Timestamp): Promise<void> {
  const unused = await read(async (tx) => {
    const known = (await tx.objectStore('meta').get(UNUSED))?.value as
      Record<string, Timestamp> | undefined;
    const used = await usedAssets(tx);
    const ids = (await tx.objectStore('assets').getAllKeys()).filter((id) => !used.has(id));
    return Object.fromEntries(ids.map((id) => [id, known?.[id] ?? now]));
  });
  const expired = Object.keys(unused).filter((id) => now - (unused[id] ?? now) > UNUSED_DAYS * DAY);
  await write(async (tx) => {
    // Se comprueba otra vez dentro de la transacción: pueden haberse pegado mientras tanto.
    const used = expired.length > 0 ? await usedAssets(tx) : new Set<string>();
    for (const id of expired) {
      if (used.has(id)) continue;
      await tx.objectStore('assets').delete(id);
      await clearPending(tx, `asset:${id}`);
      Reflect.deleteProperty(unused, id);
    }
    const snapshots = tx.objectStore('snapshots');
    for (let item = await snapshots.openCursor(); item; item = await item.continue()) {
      const { reason, creado } = item.value;
      if (reason !== 'manual' && now - creado > SNAPSHOT_DAYS * DAY) await item.delete();
    }
    await tx.objectStore('meta').put({ key: UNUSED, value: unused });
    await tx.objectStore('meta').put({ key: LAST_RUN, value: now });
  });
  if (expired.length > 0) announceBackup();
}

/** Como mucho una vez al día y en una sola pestaña. */
export default async function maintain(): Promise<void> {
  await withVaultLock(async () => {
    const last = await read((tx) => tx.objectStore('meta').get(LAST_RUN));
    if (typeof last?.value === 'number' && Math.abs(Date.now() - last.value) < DAY) return;
    await cleanUp(Date.now());
  });
}
