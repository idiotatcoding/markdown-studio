import anton from '@fontsource/anton/files/anton-latin-400-normal.woff2?url';
import courier from '@fontsource/courier-prime/files/courier-prime-latin-400-normal.woff2?url';
import courierBold from '@fontsource/courier-prime/files/courier-prime-latin-700-normal.woff2?url';
import courierBoldItalic from '@fontsource/courier-prime/files/courier-prime-latin-700-italic.woff2?url';
import courierItalic from '@fontsource/courier-prime/files/courier-prime-latin-400-italic.woff2?url';
import dmMono from '@fontsource/dm-mono/files/dm-mono-latin-400-normal.woff2?url';
import marker from '@fontsource/permanent-marker/files/permanent-marker-latin-400-normal.woff2?url';
import specialGothic from '@fontsource/special-gothic-condensed-one/files/special-gothic-condensed-one-latin-400-normal.woff2?url';
import hanken from '@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2?url';
import hankenItalic from '@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-italic.woff2?url';
import jetbrains from '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2?url';
import franklin from '@fontsource-variable/libre-franklin/files/libre-franklin-latin-wght-normal.woff2?url';
import mona from '@fontsource-variable/mona-sans/files/mona-sans-latin-wdth-normal.woff2?url';
import monaItalic from '@fontsource-variable/mona-sans/files/mona-sans-latin-wght-italic.woff2?url';
import notoDisplay from '@fontsource-variable/noto-serif-display/files/noto-serif-display-latin-wdth-normal.woff2?url';
import notoDisplayItalic from '@fontsource-variable/noto-serif-display/files/noto-serif-display-latin-wdth-italic.woff2?url';
import sourceSerif from '@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2?url';
import sourceSerifItalic from '@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-italic.woff2?url';
import stix from '@fontsource-variable/stix-two-text/files/stix-two-text-latin-wght-normal.woff2?url';
import stixItalic from '@fontsource-variable/stix-two-text/files/stix-two-text-latin-wght-italic.woff2?url';
import type { ThemeDesign } from '../types';

/** Las del sistema y las que lleva la aplicación. Nada se pide a otros servidores. */
export const FONTS = {
  system: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  humanist: "Optima, Candara, 'Noto Sans', 'Segoe UI', sans-serif",
  geometric: "'Avenir Next', Avenir, Montserrat, 'Century Gothic', 'Segoe UI', sans-serif",
  serif: "Charter, 'Bitstream Charter', Cambria, Georgia, serif",
  oldStyle: "'Iowan Old Style', 'Palatino Linotype', Palatino, 'Book Antiqua', serif",
  times: "'Times New Roman', Times, 'Liberation Serif', serif",
  mono: "ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace",
  typewriter: "'Courier Prime', 'Courier New', Courier, 'Liberation Mono', monospace",
  hanken: "'Hanken Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif",
  jetbrains: "'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace",
  specialGothic: "'Special Gothic Condensed One', 'Arial Narrow', Arial, sans-serif",
  sourceSerif: "'Source Serif 4', Charter, Cambria, Georgia, serif",
  dmMono: "'DM Mono', ui-monospace, Menlo, Consolas, monospace",
  mona: "'Mona Sans', 'Helvetica Neue', Arial, sans-serif",
  notoDisplay: "'Noto Serif Display', 'Times New Roman', Times, serif",
  stix: "'STIX Two Text', 'Times New Roman', Times, serif",
  franklin: "'Libre Franklin', 'Franklin Gothic Medium', Arial, sans-serif",
  anton: 'Anton, Impact, sans-serif',
  marker: "'Permanent Marker', cursive",
} as const;

export type FontId = keyof typeof FONTS;

/** Tercera fuente de una estructura, además de las tres que se eligen en cada tema. */
export const EXTRA_FONT: Partial<Record<ThemeDesign, string>> = {
  imprenta: FONTS.franklin,
  alternativo: FONTS.marker,
};

/** Las que dependen de lo que tenga instalado cada dispositivo. */
export const SYSTEM_FONTS = [
  'system',
  'humanist',
  'geometric',
  'serif',
  'oldStyle',
  'times',
  'mono',
] as const satisfies readonly FontId[];

interface FontFile {
  family: string;
  url: string;
  weight: string;
  italic: boolean;
  /** Anchos que admite. */
  stretch: string;
}

const file = (
  family: string,
  url: string,
  weight: string,
  italic = false,
  stretch = 'normal',
): FontFile => ({ family, url, weight, italic, stretch });

/** Español, inglés y demás lenguas de Europa occidental. El resto usa las del sistema. */
const FILES: readonly FontFile[] = [
  file('Hanken Grotesk', hanken, '100 900'),
  file('Hanken Grotesk', hankenItalic, '100 900', true),
  file('JetBrains Mono', jetbrains, '100 800'),
  file('Special Gothic Condensed One', specialGothic, '400'),
  file('Source Serif 4', sourceSerif, '200 900'),
  file('Source Serif 4', sourceSerifItalic, '200 900', true),
  file('DM Mono', dmMono, '400'),
  file('Mona Sans', mona, '200 900', false, '75% 125%'),
  file('Mona Sans', monaItalic, '200 900', true),
  file('Noto Serif Display', notoDisplay, '100 900', false, '62.5% 100%'),
  file('Noto Serif Display', notoDisplayItalic, '100 900', true, '62.5% 100%'),
  file('STIX Two Text', stix, '400 700'),
  file('STIX Two Text', stixItalic, '400 700', true),
  file('Libre Franklin', franklin, '100 900'),
  file('Courier Prime', courier, '400'),
  file('Courier Prime', courierItalic, '400', true),
  file('Courier Prime', courierBold, '700'),
  file('Courier Prime', courierBoldItalic, '700', true),
  file('Anton', anton, '400'),
  file('Permanent Marker', marker, '400'),
];

const RANGE =
  'U+0000-00FF, U+0131, U+0152-0153, U+02C6, U+02DA, U+02DC, U+2002, U+2009, U+2013-2014, ' +
  'U+2018-201A, U+201C-201E, U+2022, U+2026, U+2039-203A, U+2044, U+20AC, U+2122, U+2212';

const rule = ({ family, weight, italic, stretch }: FontFile, url: string): string =>
  `@font-face { font-family: '${family}'; font-style: ${italic ? 'italic' : 'normal'}; ` +
  `font-weight: ${weight}; font-stretch: ${stretch}; font-display: swap; src: url("${url}") format('woff2'); unicode-range: ${RANGE}; }`;

let installed = false;

/** Declara las fuentes en la página. El navegador solo descarga las que usa el documento. */
export function installFonts(): void {
  if (installed) return;
  installed = true;
  const style = document.createElement('style');
  // La primera ya está en `styles.css`: declararla dos veces haría parpadear el texto.
  style.textContent = FILES.slice(1).map((font) => rule(font, font.url)).join('\n');
  document.head.append(style);
}

/** Archivos de las fuentes que aparecen en una lista de nombres. */
export function filesOf(stack: string): readonly FontFile[] {
  const families = stack.split(',').map((family) => family.trim().replace(/^['"]|['"]$/g, ''));
  return FILES.filter(({ family }) => families.includes(family));
}

/** `@font-face` con el archivo dentro, para el `.html`. `embed` convierte cada dirección en `data:`. */
export async function embeddedFonts(
  files: readonly FontFile[],
  embed: (url: string) => Promise<string>,
): Promise<string> {
  return (await Promise.all(files.map(async (font) => rule(font, await embed(font.url))))).join('\n');
}

const FAMILY = /^(?:[\p{L}_-][\p{L}\p{N} _-]*|'[\p{L}\p{N} _.-]+'|"[\p{L}\p{N} _.-]+")$/u;

/** Lista de nombres de fuente. Sin funciones ni signos con los que se pudiera salir de la propiedad. */
export function parseFont(raw: string): string | null {
  if (raw.length > 200) return null;
  const families = raw.split(',').map((family) => family.trim());
  return families.every((family) => FAMILY.test(family)) ? families.join(', ') : null;
}
