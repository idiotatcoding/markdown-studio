import { type Asset } from '../types';

/** Extensiones que se admiten y su tipo. SVG no: puede contener scripts. */
const TYPES: Partial<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
};
const IMAGE = /\.(png|jpe?g|gif|webp|avif|svg|bmp|tiff?|heic)$/i;

export const isImageFile = (name: string): boolean => IMAGE.test(name);

export const imageType = (name: string): string | undefined =>
  TYPES[/\.(\w+)$/.exec(name)?.[1]?.toLowerCase() ?? ''];

export function imageExtension({ mimeType }: Pick<Asset, 'mimeType'>): string {
  return Object.entries(TYPES).find(([, type]) => type === mimeType)?.[0] ?? 'png';
}

/** Ruta sin `.` ni `..`, para comparar. null si sale de lo importado o es una dirección. */
export function resolvePath(target: string, folder: string): string | null {
  if (/^[a-z][a-z\d+.-]*:|^\/\/|^#/i.test(target)) return null;
  let path = target.replace(/[?#].*$/, '');
  try {
    path = decodeURIComponent(path);
  } catch {
    // Un `%` suelto forma parte del nombre.
  }
  const parts = path.startsWith('/') ? [] : folder.split('/').filter(Boolean);
  for (const part of path.split(/[\\/]/)) {
    if (part === '..') {
      if (parts.length === 0) return null;
      parts.pop();
    } else if (part !== '' && part !== '.') parts.push(part);
  }
  return parts.join('/').normalize('NFC');
}

/** `![alt](ruta)`, `<img src="ruta">`, `[ref]: ruta` y `![[archivo]]` de Obsidian. */
const REFERENCES =
  /(!\[(?:[^\]\\]|\\.)*\]\(\s*)(<[^>\n]+>|[^)\s]+)|(<img\b[^>]*?\ssrc\s*=\s*["'])([^"'\n]+)|(^ {0,3}\[[^\]\n]+\]:[^\S\n]*)(\S+)|!\[\[([^\]|\n]+)(?:\|[^\]\n]*)?\]\]/gim;

/**
 * Cambia las rutas de imagen por lo que devuelva `find`. `wiki` indica que solo hay un nombre de
 * archivo, sin ruta. Lo que no se encuentre se queda como está.
 */
export async function replaceImages(
  text: string,
  find: (target: string, wiki: boolean) => Promise<string | null>,
): Promise<string> {
  let result = '';
  let last = 0;
  for (const match of text.matchAll(REFERENCES)) {
    const [whole, markdown, path = '', html, source = '', reference, target = '', wiki] = match;
    const prefix = markdown ?? html ?? reference;
    const url = (path || source || target).replace(/^<(.*)>$/, '$1');
    const found = await find(wiki?.trim() ?? url, wiki !== undefined);
    if (found === null) continue;
    const name = wiki?.trim().replace(/^.*\//, '').replace(/\.\w+$/, '') ?? '';
    result += text.slice(last, match.index) + (prefix ? prefix + found : `![${name}](${found})`);
    last = match.index + whole.length;
  }
  return result + text.slice(last);
}
