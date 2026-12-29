import type { Asset } from '../types';
import { markPending, openDatabase, write } from './database';
import { sha256 } from './hash';

export const MAX_ASSET_BYTES = 5 * 1024 * 1024;

/** Sin SVG: puede contener scripts. */
export const isSupportedImage = (type: string): boolean =>
  /^image\/(png|jpeg|gif|webp|avif)$/.test(type);

export async function saveAsset(data: Blob, nombre: string): Promise<string> {
  const asset: Asset = {
    id: crypto.randomUUID(),
    nombre,
    mimeType: data.type,
    size: data.size,
    hash: await sha256(await data.arrayBuffer()),
    data,
    creado: Date.now(),
  };
  await write(async (tx) => {
    await tx.objectStore('assets').add(asset);
    await markPending(tx, `asset:${asset.id}`);
  });
  return asset.id;
}

const urls = new Map<string, string>();

/** URL `blob:` de una imagen guardada, o null si no está en este dispositivo. */
export async function assetUrl(id: string): Promise<string | null> {
  const known = urls.get(id);
  if (known) return known;
  const asset = await (await openDatabase()).get('assets', id);
  if (!asset) return null;
  const url = urls.get(id) ?? URL.createObjectURL(asset.data);
  urls.set(id, url);
  return url;
}
