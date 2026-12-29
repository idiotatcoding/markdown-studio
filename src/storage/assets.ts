import type { Asset, StoredAsset } from '../types';
import { markPending, openDatabase, write } from './database';
import { sha256 } from './hash';

export const MAX_ASSET_BYTES = 5 * 1024 * 1024;

/** Sin SVG: puede contener scripts. */
export const isSupportedImage = (type: string): boolean =>
  /^image\/(png|jpeg|gif|webp|avif)$/.test(type);

/** Imágenes guardadas que usa un texto. */
export const assetsIn = (text: string): string[] =>
  [...text.matchAll(/asset:([\w-]+)/g)].flatMap(([, id]) => (id ? [id] : []));

let blobsAllowed: Promise<boolean> | null = null;

/** Lo prueba una sola vez, con una escritura que se cancela. */
async function tryBlob(): Promise<boolean> {
  const tx = (await openDatabase()).transaction('meta', 'readwrite');
  tx.done.catch(() => undefined);
  try {
    await tx.store.put({ key: 'blob-test', value: new Blob(['x']) });
  } catch {
    return false;
  }
  tx.abort();
  return true;
}

/** La imagen como la admite este navegador. Hay que llamarla antes de abrir la transacción. */
export async function toStored(asset: Asset): Promise<StoredAsset> {
  blobsAllowed ??= tryBlob();
  return (await blobsAllowed) ? asset : { ...asset, data: await asset.data.arrayBuffer() };
}

export const fromStored = ({ data, ...asset }: StoredAsset): Asset => ({
  ...asset,
  data: data instanceof ArrayBuffer ? new Blob([data], { type: asset.mimeType }) : data,
});

export async function getAsset(id: string): Promise<Asset | null> {
  const asset = await (await openDatabase()).get('assets', id);
  return asset ? fromStored(asset) : null;
}

export async function saveAsset(data: Blob, nombre: string): Promise<string> {
  const asset = await toStored({
    id: crypto.randomUUID(),
    nombre,
    mimeType: data.type,
    size: data.size,
    hash: await sha256(await data.arrayBuffer()),
    data,
    creado: Date.now(),
  });
  await write(async (tx) => {
    await tx.objectStore('assets').add(asset);
    await markPending(tx, `asset:${asset.id}`);
  });
  return asset.id;
}

const channel =
  typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('markdown-studio:assets');
type AssetsListener = (ids: readonly string[]) => void;
const listeners = new Set<AssetsListener>();

/** Han llegado imágenes de otro sitio: puede haber huecos que rellenar. */
export const onAssetsAdded = (listener: AssetsListener) => listeners.add(listener);

const emit: AssetsListener = (ids) => {
  listeners.forEach((listener) => {
    listener(ids);
  });
};

/** Tras guardar imágenes que no se han pegado aquí: también avisa a las demás pestañas. */
export function announceAssets(ids: readonly string[]): void {
  if (ids.length === 0) return;
  channel?.postMessage(ids);
  emit(ids);
}

channel?.addEventListener('message', ({ data }: MessageEvent<string[]>) => {
  emit(data);
});

const urls = new Map<string, string>();

/** URL `blob:` de una imagen guardada, o null si no está en este dispositivo. */
export async function assetUrl(id: string): Promise<string | null> {
  const known = urls.get(id);
  if (known) return known;
  const asset = await getAsset(id);
  if (!asset) return null;
  const url = urls.get(id) ?? URL.createObjectURL(asset.data);
  urls.set(id, url);
  return url;
}
