import b612Bold from '@fontsource/b612/files/b612-latin-700-normal.woff2?url';
import b612BoldItalic from '@fontsource/b612/files/b612-latin-700-italic.woff2?url';
import b612Italic from '@fontsource/b612/files/b612-latin-400-italic.woff2?url';
import b612 from '@fontsource/b612/files/b612-latin-400-normal.woff2?url';
import fell from '@fontsource/im-fell-double-pica/files/im-fell-double-pica-latin-400-normal.woff2?url';
import bricolage from '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2?url';
import garamondItalic from '@fontsource-variable/eb-garamond/files/eb-garamond-latin-wght-italic.woff2?url';
import garamond from '@fontsource-variable/eb-garamond/files/eb-garamond-latin-wght-normal.woff2?url';
import familjenItalic from '@fontsource-variable/familjen-grotesk/files/familjen-grotesk-latin-wght-italic.woff2?url';
import familjen from '@fontsource-variable/familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2?url';
import martian from '@fontsource-variable/martian-mono/files/martian-mono-latin-wght-normal.woff2?url';
import overpassItalic from '@fontsource-variable/overpass/files/overpass-latin-wght-italic.woff2?url';
import overpass from '@fontsource-variable/overpass/files/overpass-latin-wght-normal.woff2?url';
import overpassMono from '@fontsource-variable/overpass-mono/files/overpass-mono-latin-wght-normal.woff2?url';
import piazzollaItalic from '@fontsource-variable/piazzolla/files/piazzolla-latin-wght-italic.woff2?url';
import piazzolla from '@fontsource-variable/piazzolla/files/piazzolla-latin-wght-normal.woff2?url';
import sometype from '@fontsource-variable/sometype-mono/files/sometype-mono-latin-wght-normal.woff2?url';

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
  overpass: "Overpass, 'Segoe UI', Roboto, sans-serif",
  overpassMono: "'Overpass Mono', ui-monospace, Menlo, Consolas, monospace",
  fell: "'IM Fell Double Pica', 'Iowan Old Style', Palatino, serif",
  garamond: "'EB Garamond', Garamond, 'Iowan Old Style', Palatino, serif",
  bricolage: "'Bricolage Grotesque', 'Segoe UI', Roboto, sans-serif",
  familjen: "'Familjen Grotesk', 'Segoe UI', Roboto, sans-serif",
  sometype: "'Sometype Mono', ui-monospace, Menlo, Consolas, monospace",
  martian: "'Martian Mono', ui-monospace, Menlo, Consolas, monospace",
  b612: "B612, 'Segoe UI', Roboto, sans-serif",
  piazzolla: 'Piazzolla, Charter, Cambria, Georgia, serif',
} as const;

export type FontId = keyof typeof FONTS;

/** Las que dependen de lo que tenga instalado cada dispositivo. */
export const SYSTEM_FONTS = [
  'system',
  'humanist',
  'geometric',
  'serif',
  'oldStyle',
  'times',
  'mono',
  'typewriter',
] as const satisfies readonly FontId[];

interface FontFile {
  family: string;
  url: string;
  weight: string;
  italic: boolean;
}

const file = (family: string, url: string, weight: string, italic = false): FontFile => ({
  family,
  url,
  weight,
  italic,
});

/** Español, inglés y demás lenguas de Europa occidental. El resto usa las del sistema. */
const FILES: readonly FontFile[] = [
  file('Overpass', overpass, '100 900'),
  file('Overpass', overpassItalic, '100 900', true),
  file('Overpass Mono', overpassMono, '300 700'),
  file('IM Fell Double Pica', fell, '400'),
  file('EB Garamond', garamond, '400 800'),
  file('EB Garamond', garamondItalic, '400 800', true),
  file('Bricolage Grotesque', bricolage, '200 800'),
  file('Familjen Grotesk', familjen, '400 700'),
  file('Familjen Grotesk', familjenItalic, '400 700', true),
  file('Sometype Mono', sometype, '400 700'),
  file('Martian Mono', martian, '100 800'),
  file('B612', b612, '400'),
  file('B612', b612Italic, '400', true),
  file('B612', b612Bold, '700'),
  file('B612', b612BoldItalic, '700', true),
  file('Piazzolla', piazzolla, '100 900'),
  file('Piazzolla', piazzollaItalic, '100 900', true),
];

const RANGE =
  'U+0000-00FF, U+0131, U+0152-0153, U+02C6, U+02DA, U+02DC, U+2002, U+2009, U+2013-2014, ' +
  'U+2018-201A, U+201C-201E, U+2022, U+2026, U+2039-203A, U+2044, U+20AC, U+2122, U+2212';

const rule = ({ family, weight, italic }: FontFile, url: string): string =>
  `@font-face { font-family: '${family}'; font-style: ${italic ? 'italic' : 'normal'}; ` +
  `font-weight: ${weight}; font-display: swap; src: url("${url}") format('woff2'); unicode-range: ${RANGE}; }`;

let installed = false;

/** Declara las fuentes en la página. El navegador solo descarga las que usa el documento. */
export function installFonts(): void {
  if (installed) return;
  installed = true;
  const style = document.createElement('style');
  style.textContent = FILES.map((font) => rule(font, font.url)).join('\n');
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
