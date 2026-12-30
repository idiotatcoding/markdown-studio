import { cleanName, DEFAULT_THEME, normalizeText } from '../documents/model';
import { fromBase64, toBase64 } from '../storage/base64';
import { transform } from '../storage/transform';
import { PRESET_NAMES } from '../themes/library';

/** El texto va detrás de `#`: el navegador no manda esa parte a ningún servidor. */
const LINK = /^#doc(?:=|%3d)([\w-]+)/i;
/** Uno pequeño puede ocupar muchísimo al descomprimirlo. */
const MAX_TEXT_BYTES = 2 * 1024 * 1024;

/** A partir de aquí, algunas aplicaciones de correo y de mensajería lo cortan. */
export const LONG_LINK = 8000;
/** Lo que cabe en un mensaje de WhatsApp. */
export const MAX_LINK = 60_000;

export interface SharedDocument {
  nombre: string;
  contenido: string;
  temaId: string;
}

const isPreset = (id: unknown): id is string => typeof id === 'string' && Object.hasOwn(PRESET_NAMES, id);

export async function createLink({ nombre, contenido, temaId }: SharedDocument): Promise<string> {
  const theme = isPreset(temaId) && temaId !== DEFAULT_THEME ? { h: temaId } : {};
  const bytes = new TextEncoder().encode(JSON.stringify({ n: nombre, t: contenido, ...theme }));
  if (bytes.length > MAX_TEXT_BYTES) throw new RangeError('Demasiado largo');
  // Con `deflate`, y no `deflate-raw`, lleva una suma: un enlace cortado o cambiado no se abre.
  const packed = await transform(bytes, new CompressionStream('deflate'));
  const text = (await toBase64(new Blob([packed])))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
  return `${location.origin}/#doc=${text}`;
}

/** Lo que lleva el enlace, o null si está incompleto o dañado. Nada de lo que trae es de fiar. */
export async function readLink(hash: string): Promise<SharedDocument | null> {
  const packed = LINK.exec(hash)?.[1];
  if (!packed) return null;
  try {
    const bytes = await transform(
      fromBase64(packed.replaceAll('-', '+').replaceAll('_', '/')),
      new DecompressionStream('deflate'),
      MAX_TEXT_BYTES,
    );
    const data = JSON.parse(new TextDecoder().decode(bytes)) as Partial<Record<string, unknown>> | null;
    if (typeof data?.n !== 'string' || typeof data.t !== 'string') return null;
    const nombre = cleanName(data.n);
    if (!nombre) return null;
    return {
      nombre,
      contenido: normalizeText(data.t),
      temaId: isPreset(data.h) ? data.h : DEFAULT_THEME,
    };
  } catch {
    return null;
  }
}
