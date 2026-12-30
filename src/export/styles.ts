import documentCss from '../themes/document.css?inline';
import { DESIGN_CSS } from '../themes/designs';
import { mix, readable } from '../themes/color';
import { themeVariables } from '../themes/variables';
import type { DocumentTheme } from '../types';
import type { PdfOptions } from './frontPages';

/** Texto dentro de una cadena de CSS, también cuando la hoja va dentro de `<style>`. */
const cssString = (text: string): string =>
  `"${text.replace(/[^\p{L}\p{N} ]/gu, (char) => `\\${(char.codePointAt(0) ?? 0).toString(16)} `)}"`;

interface PageText {
  title: string;
  /** Contenido de CSS para el número de página. */
  page: (page: string, pages: string) => string;
}

/** Hueco de un A4 dentro de sus márgenes, en milímetros. */
const MARGIN = 15;
export const PAGE_WIDTH = 210 - 2 * MARGIN;
export const PAGE_HEIGHT = 297 - 2 * MARGIN;

/** Cómo cambia el documento en el papel. */
const PRINTED = `
  main.md-content { max-width: none; }
  .md-content pre { overflow: visible; white-space: pre-wrap; overflow-wrap: anywhere; }
  .md-table, .md-math-display { overflow: visible; }
  .md-content :is(h1, h2, h3, h4, h5, h6), .md-callout-title { break-after: avoid; break-inside: avoid; }
  .md-content :is(tr, img, blockquote, figure), .md-card, .md-code, .md-callout, .md-diagram, .md-math-display { break-inside: avoid; }
  .md-content thead { display: table-header-group; }
  .md-content p { orphans: 3; widows: 3; }`;

type PageOptions = Pick<PdfOptions, 'numbers' | 'cover'>;

/** A4 con cabecera y numeración. Los navegadores sin cajas de margen las pasan por alto. */
function pageCss(
  { colors, typography }: DocumentTheme,
  { title, page }: PageText,
  { numbers, cover }: PageOptions = { numbers: true, cover: null },
): string {
  const { background, text } = colors;
  const color = readable(mix(text, background, 0.3), background);
  const box = `font: 9pt ${typography.bodyFont}; color: ${color};`;
  return `
@page {
  size: A4;
  margin: ${MARGIN}mm;
  background: ${background};
${
  numbers
    ? `  @top-center { content: ${cssString(title)}; ${box} }
  @bottom-center { content: ${page('counter(page)', 'counter(pages)')}; ${box} }`
    : ''
}
}
${cover ? '@page :first { @top-center { content: none; } @bottom-center { content: none; } }' : ''}
@media print {
  html, body { background: ${background} !important; }
  html { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  body { padding: 0; }
${PRINTED}
}`;
}

const sheet = ({ design }: DocumentTheme): string => documentCss + (design ? DESIGN_CSS[design] : '');

const declarations = (theme: DocumentTheme): string =>
  Object.entries(themeVariables(theme))
    .map(([name, value]) => `${name}: ${value};`)
    .join(' ');

/** `fonts`: las `@font-face` de las fuentes que van dentro del archivo. */
export const fileCss = (theme: DocumentTheme, text: PageText, fonts = ''): string => `${fonts}
:root { ${declarations(theme)} }
*, *::before, *::after { box-sizing: border-box; }
body { margin: 0; padding: 40px 20px; background: var(--surface); container-type: inline-size; }
:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
${sheet(theme)}${pageCss(theme, text)}`;

/** En pantalla ocupa su sitio sin verse: así se cargan las fuentes antes de imprimir. */
export const printCss = (theme: DocumentTheme, text: PageText, options: PageOptions): string => `
.print-root { container-type: inline-size; ${declarations(theme)} }
${sheet(theme)}${pageCss(theme, text, options)}
@media screen {
  .print-root { position: fixed; top: 0; left: 0; width: ${PAGE_WIDTH}mm; visibility: hidden; pointer-events: none; }
}
@media print {
  html { color-scheme: only light !important; }
  body > :not(.print-root) { display: none !important; }
}`;

/** Lo del papel, en la pantalla y solo dentro de lo que se va a imprimir, para medirlo. */
export const measureCss = (theme: DocumentTheme): string =>
  `@scope (.print-root) {${sheet(theme).replaceAll('@media print', '@media all')}${PRINTED}}`;
