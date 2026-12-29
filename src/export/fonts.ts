import { toBase64 } from '../storage/base64';
import { embeddedFonts, EXTRA_FONT, filesOf } from '../themes/fonts';
import type { DocumentTheme } from '../types';

async function embed(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`No se ha podido leer la fuente: ${response.status}`);
  return `data:font/woff2;base64,${await toBase64(await response.blob())}`;
}

const CODE = 'code, pre, kbd, samp';
const ITALIC = 'em, i, cite, dfn, address, var, blockquote, th, h4, h5, h6';

/**
 * Fuentes del tema que usa el documento, para llevarlas dentro del archivo. Sin las que no hacen
 * falta pesa bastante menos. Si no se pueden leer, el archivo se ve con las del sistema.
 */
export async function fontsFor(main: HTMLElement, { typography, design }: DocumentTheme): Promise<string> {
  const italic = main.querySelector(ITALIC) !== null;
  const stacks = [
    typography.bodyFont,
    typography.headingFont,
    (design && EXTRA_FONT[design]) ?? '',
    ...(main.querySelector(CODE) ? [typography.codeFont] : []),
  ];
  const files = new Set(stacks.flatMap(filesOf).filter((file) => italic || !file.italic));
  try {
    return await embeddedFonts([...files], embed);
  } catch {
    return '';
  }
}
