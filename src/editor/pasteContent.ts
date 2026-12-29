import { dictionaries } from '../i18n';
import { notify } from '../state/notice';
import { isSupportedImage, MAX_ASSET_BYTES, saveAsset } from '../storage/assets';
import type { Locale } from '../types';
import { htmlToMarkdown } from './htmlToMarkdown';

/** Guarda una imagen en el dispositivo y devuelve el Markdown que la muestra. */
async function storeImage(data: Blob, name: string, locale: Locale): Promise<string | null> {
  const t = dictionaries[locale];
  try {
    if (!isSupportedImage(data.type)) {
      notify(t.imageUnsupported);
      return null;
    }
    if (data.size > MAX_ASSET_BYTES) {
      notify(t.imageTooLarge(MAX_ASSET_BYTES / 1024 / 1024));
      return null;
    }
    const id = await saveAsset(data, name);
    const alt = name.replace(/\.\w+$/, '').replace(/[[\]\\]/g, '');
    return `![${alt}](asset:${id})`;
  } catch {
    notify(t.imageFailed);
    return null;
  }
}

/** Las imágenes incrustadas en el HTML llenarían el documento de base64: van al almacén. */
async function extractDataImages(markdown: string, locale: Locale): Promise<string> {
  let result = markdown;
  for (const [match, alt = '', type = '', base64 = ''] of markdown.matchAll(
    /!\[([^\]]*)\]\(data:(image\/[a-z]+);base64,([^)\s]+)\)/g,
  )) {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const image = await storeImage(new Blob([bytes], { type }), alt || dictionaries[locale].image, locale);
    result = result.replace(match, () => image ?? '');
  }
  return result;
}

export const convertHtml = async (html: string, locale: Locale): Promise<string> =>
  extractDataImages(htmlToMarkdown(html), locale);

export async function storeImages(images: File[], locale: Locale): Promise<string | null> {
  const stored = await Promise.all(images.map((image) => storeImage(image, image.name, locale)));
  return stored.filter((text) => text !== null).join('\n\n') || null;
}
