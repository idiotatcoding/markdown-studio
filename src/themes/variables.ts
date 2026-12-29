import type { CSSProperties } from 'react';
import type { DocumentTheme, ThemeDesign } from '../types';
import { isDark, mix, readable } from './color';

interface Palette {
  keyword: string;
  string: string;
  number: string;
  type: string;
  name: string;
  note: string;
  tip: string;
  important: string;
  warning: string;
  caution: string;
  focus: string;
}

/** Colores del código y de los avisos. `readable` los ajusta al fondo de cada tema. */
const LIGHT: Palette = {
  keyword: '#8a2da8',
  string: '#1b6b3a',
  number: '#9a4a00',
  type: '#0f6674',
  name: '#1552ad',
  note: '#1552ad',
  tip: '#1b6b3a',
  important: '#8a2da8',
  warning: '#8a4b00',
  caution: '#b3261e',
  focus: '#1d6fe2',
};
const DARK: Palette = {
  keyword: '#d9a5f2',
  string: '#8fd6a8',
  number: '#f2b880',
  type: '#7fd3e0',
  name: '#8fbcff',
  note: '#8fbcff',
  tip: '#8fd6a8',
  important: '#d9a5f2',
  warning: '#ffc266',
  caution: '#ffa39c',
  focus: '#6ba6ff',
};

/** Cada estructura cambia los que no van con su idea. */
const PALETTES: Record<ThemeDesign, Partial<Palette>> = {
  // El panel de horarios, en ámbar. Los avisos siguen los colores de la señalización.
  anden: {
    keyword: '#ffbf47',
    string: '#7fe0b5',
    number: '#ffe0a3',
    type: '#9ad7ff',
    name: '#ffffff',
    note: '#0b4ea2',
    tip: '#00694b',
    important: '#6a2c91',
  },
  // Pigmentos de la época: bermellón, azurita, cardenillo y ocre.
  rubrica: {
    keyword: '#a32a14',
    string: '#2c6350',
    number: '#7d5200',
    type: '#7a2b52',
    name: '#28487a',
    note: '#28487a',
    tip: '#2c6350',
    important: '#7a2b52',
    warning: '#7d5200',
    caution: '#a32a14',
  },
  // Solo hay dos tintas.
  bitono: {
    keyword: '#b0105c',
    string: '#4a58ad',
    number: '#b0105c',
    type: '#1c2a86',
    name: '#1c2a86',
    note: '#1c2a86',
    tip: '#1c2a86',
    important: '#1c2a86',
    warning: '#b0105c',
    caution: '#b0105c',
  },
  // Lápices de corrección sobre el azul.
  cianotipo: {
    keyword: '#a9d3f5',
    string: '#ffe08a',
    number: '#ffc49b',
    type: '#a6ecd4',
    name: '#ffffff',
    note: '#cfe6fb',
    tip: '#a6ecd4',
    important: '#ffe08a',
    warning: '#ffc46b',
    caution: '#ffb0a3',
  },
  // Sin azules: velarían el papel.
  revelado: {
    keyword: '#ff8263',
    string: '#e9bd72',
    number: '#ffb08c',
    type: '#e0a3a0',
    name: '#ffe4d6',
    note: '#ffc9b3',
    tip: '#d9c07c',
    important: '#ff9a7a',
    warning: '#ffb938',
    caution: '#ff6f55',
    focus: '#ffb08c',
  },
};

/**
 * Variables de CSS de un tema. Redefinen las de la aplicación dentro de la vista previa, así que
 * los controles que hay en ella también siguen al documento.
 */
export function themeVariables({
  colors,
  typography,
  headingStyle,
  design,
}: DocumentTheme): Record<string, string> {
  const { background, text, codeBackground } = colors;
  const own = design ? PALETTES[design] : {};
  const page = { ...(isDark(background) ? DARK : LIGHT), ...own };
  const code = { ...(isDark(codeBackground) ? DARK : LIGHT), ...own };
  const subtle = mix(background, text, 0.04);
  const syntax = (color: string) => readable(color, codeBackground);
  const callout = (color: string) => readable(color, subtle);
  return {
    'color-scheme': isDark(background) ? 'dark' : 'light',
    '--surface': background,
    '--surface-subtle': subtle,
    '--text': text,
    '--text-muted': readable(mix(text, background, 0.3), subtle),
    '--border': mix(background, text, 0.15),
    '--accent': colors.accent,
    '--on-accent': readable(background, colors.accent),
    '--accent-soft': mix(background, colors.accent, 0.14),
    '--focus': readable(page.focus, background, 3),
    '--warning': callout(page.warning),
    '--callout-note': callout(page.note),
    '--callout-tip': callout(page.tip),
    '--callout-important': callout(page.important),
    '--callout-warning': callout(page.warning),
    '--callout-caution': callout(page.caution),
    '--syntax-keyword': syntax(code.keyword),
    '--syntax-string': syntax(code.string),
    '--syntax-number': syntax(code.number),
    '--syntax-type': syntax(code.type),
    '--syntax-name': syntax(code.name),
    '--syntax-comment': syntax(mix(colors.codeText, codeBackground, 0.35)),
    '--md-heading': colors.heading,
    '--md-link': colors.link,
    '--md-code-background': codeBackground,
    '--md-code-text': colors.codeText,
    '--md-quote-border': colors.quoteBorder,
    '--md-table-border': colors.tableBorder,
    '--md-body-font': typography.bodyFont,
    '--md-heading-font': typography.headingFont,
    '--font-mono': typography.codeFont,
    '--md-font-size': `${typography.fontSize}px`,
    '--md-line-height': String(typography.lineHeight),
    '--md-max-width': `${typography.maxWidth}px`,
    '--md-h2-bar': headingStyle === 'bar' ? '4px' : '0px',
    '--md-h2-indent': headingStyle === 'bar' ? '12px' : '0px',
    '--md-h2-line': headingStyle === 'line' ? '1px' : '0px',
  };
}

/** Las mismas variables para el `style` de React, que escribe las propiedades de otra forma. */
export function themeStyle(theme: DocumentTheme): CSSProperties {
  const { 'color-scheme': colorScheme, ...variables } = themeVariables(theme);
  return { colorScheme, ...variables };
}

export interface DiagramColors {
  dark: boolean;
  font: string;
  [variable: string]: string | boolean;
}

/** Variables del tema `base` de Mermaid, que calcula a partir de ellas las que faltan. */
export function diagramColors({ colors, typography }: DocumentTheme): DiagramColors {
  const { background, text, heading, accent } = colors;
  const node = mix(background, accent, 0.14);
  const line = readable(accent, background, 3);
  return {
    dark: isDark(background),
    font: typography.bodyFont,
    background,
    primaryColor: node,
    primaryTextColor: readable(heading, node),
    primaryBorderColor: line,
    secondaryColor: mix(background, heading, 0.12),
    tertiaryColor: mix(background, text, 0.05),
    lineColor: text,
    textColor: text,
    edgeLabelBackground: background,
    noteBkgColor: mix(background, accent, 0.25),
    noteTextColor: readable(text, mix(background, accent, 0.25)),
    noteBorderColor: line,
  };
}
