import { cleanName } from '../documents/model';
import { getAllDocuments } from '../documents/repository';
import { DAY } from '../state/time';
import {
  assetsIn,
  getAsset,
  isSupportedImage,
  MAX_ASSET_BYTES,
  toStored,
} from '../storage/assets';
import { sha256 } from '../storage/hash';
import { isHash, isTime, parseObject } from '../storage/validate';
import type { Asset } from '../types';
import { addRemoteAsset, getAssetIds, markAssetsUploaded, trackUnused } from './imageStore';
import { type Remote, type RemoteFile, SyncError } from './remote';

/** Como en el dispositivo: una imagen cortada de un documento puede acabar en otro días después. */
const UNUSED_LIMIT = 30 * DAY;

type Meta = Omit<Asset, 'id' | 'data'>;
type RemoteImage = Meta & { id: string; fileId: string };

const fileName = (id: string, mimeType: string) =>
  `${id}.${mimeType.replace('image/', '').replace('jpeg', 'jpg')}`;

const serialize = ({ nombre, mimeType, size, hash, creado }: Meta): string =>
  JSON.stringify({ nombre, mimeType, size, hash, creado });

/** null si no es una imagen de la aplicación o si alguien ha cambiado el archivo en Drive. */
function parse(file: RemoteFile): RemoteImage | null {
  const id = /^([\w-]{1,100})\.(?:png|jpg|gif|webp|avif)$/.exec(file.name)?.[1];
  const { nombre, mimeType, size, hash, creado } = parseObject(file.description);
  if (!id || !isHash(hash) || typeof mimeType !== 'string' || !isSupportedImage(mimeType)) return null;
  if (!isTime(size) || size > MAX_ASSET_BYTES) return null;
  if (file.sha256 && hash !== `sha256:${file.sha256}`) return null;
  return {
    id,
    fileId: file.id,
    nombre: typeof nombre === 'string' ? cleanName(nombre) : '',
    mimeType,
    size,
    hash,
    creado: isTime(creado) ? creado : Date.now(),
  };
}

export interface ImagePlan {
  uploads: string[];
  downloads: RemoteImage[];
  /** Archivos de Drive que no usa ningún documento. */
  unused: string[];
}

/** Una imagen no cambia nunca: solo cuenta quién la tiene y si algún documento la usa. */
export async function planImages(files: readonly RemoteFile[]): Promise<ImagePlan> {
  const images = files.flatMap((file) => parse(file) ?? []);
  const remote = new Map(images.map((image) => [image.id, image]));
  const used = new Set((await getAllDocuments()).flatMap(({ contenido }) => assetsIn(contenido)));
  const local = await getAssetIds();
  await markAssetsUploaded([...remote.keys()].filter((id) => local.has(id)));
  return {
    uploads: [...used].filter((id) => local.has(id) && !remote.has(id)),
    downloads: [...remote.values()].filter(({ id }) => used.has(id) && !local.has(id)),
    unused: images.filter(({ id }) => !used.has(id)).map(({ fileId }) => fileId),
  };
}

export async function uploadImage(remote: Remote, id: string): Promise<void> {
  const asset = await getAsset(id);
  if (!asset) return;
  const content = new Blob([asset.data], { type: asset.mimeType });
  const file = await remote.create(fileName(id, asset.mimeType), serialize(asset), content);
  if (file.sha256 && asset.hash !== `sha256:${file.sha256}`) throw new SyncError('unexpected');
  await markAssetsUploaded([id]);
}

export async function downloadImage(
  remote: Remote,
  { fileId, ...meta }: RemoteImage,
): Promise<void> {
  const bytes = await remote.downloadBytes(fileId, meta.size);
  if ((await sha256(bytes)) !== meta.hash) throw new SyncError('unexpected');
  const data = new Blob([bytes], { type: meta.mimeType });
  await addRemoteAsset(await toStored({ ...meta, size: bytes.byteLength, data }));
}

/** Retira de Drive las que llevan 30 días sin uso. Drive las guarda otros 30 en su papelera. */
export async function retireImages(remote: Remote, unused: readonly string[]): Promise<void> {
  for (const fileId of await trackUnused(unused, Date.now(), UNUSED_LIMIT)) await remote.trash(fileId);
}
