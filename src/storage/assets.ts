import { type DBSchema, type IDBPDatabase, openDB } from 'idb';
import type { Asset, StorageSchema } from '../types';

export const MAX_ASSET_BYTES = 5 * 1024 * 1024;

/** Sin SVG: puede contener scripts. */
export const isSupportedImage = (type: string): boolean =>
  /^image\/(png|jpeg|gif|webp|avif)$/.test(type);

interface Schema extends DBSchema {
  assets: StorageSchema['assets'];
}

let database: Promise<IDBPDatabase<Schema>> | null = null;

/** Solo existe el almacén de imágenes: la Fase 3 añadirá los demás con una migración. */
function open(): Promise<IDBPDatabase<Schema>> {
  database ??= openDB<Schema>('markdown-studio', 1, {
    upgrade(db) {
      db.createObjectStore('assets', { keyPath: 'id' });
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

export async function saveAsset(data: Blob, nombre: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await data.arrayBuffer()));
  const asset: Asset = {
    id: crypto.randomUUID(),
    nombre,
    mimeType: data.type,
    size: data.size,
    hash: `sha256:${[...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`,
    data,
    creado: Date.now(),
  };
  await (await open()).add('assets', asset);
  return asset.id;
}

const urls = new Map<string, string>();

/** URL `blob:` de una imagen guardada, o null si no está en este dispositivo. */
export async function assetUrl(id: string): Promise<string | null> {
  const known = urls.get(id);
  if (known) return known;
  const asset = await (await open()).get('assets', id);
  if (!asset) return null;
  const url = urls.get(id) ?? URL.createObjectURL(asset.data);
  urls.set(id, url);
  return url;
}
