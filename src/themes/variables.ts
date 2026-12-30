import type { CSSProperties } from 'react';
import type { DocumentTheme, ThemeColors, ThemeDesign } from '../types';
import { isDark, mix, readable } from './color';
import { EXTRA_FONT } from './fonts';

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

/** El único color de Alternativo. Sobre papel claro solo sirve de fondo. */
const HIGHLIGHTER = '#ffee00';

/** Los temas con estructura se escriben con su tinta: solo cambia lo que hay que distinguir. */
function inks({ text, accent, codeBackground, codeText }: ThemeColors, design: ThemeDesign) {
  // Donde el código va en negativo, el fluorescente se lee bien.
  const strong = design === 'alternativo' && isDark(codeBackground) ? HIGHLIGHTER : accent;
  return {
    note: text,
    tip: text,
    important: text,
    keyword: design === 'suizo' || design === 'alternativo' ? strong : codeText,
    string: mix(codeText, codeBackground, 0.3),
    number: codeText,
    type: codeText,
    name: codeText,
    warning: accent,
    caution: accent,
    focus: accent,
  };
}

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
  const own = design ? inks(colors, design) : {};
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
    ...(design === 'alternativo'
      ? {
          '--highlighter': HIGHLIGHTER,
          '--md-link-line': isDark(background) ? HIGHLIGHTER : colors.link,
        }
      : {}),
    '--md-code-background': codeBackground,
    '--md-code-text': colors.codeText,
    '--md-quote-border': colors.quoteBorder,
    '--md-table-border': colors.tableBorder,
    '--md-body-font': typography.bodyFont,
    '--md-heading-font': typography.headingFont,
    '--font-mono': typography.codeFont,
    ...(design && EXTRA_FONT[design] ? { '--md-extra-font': EXTRA_FONT[design] } : {}),
    '--md-font-size': `${typography.fontSize}px`,
    '--md-line-height': String(typography.lineHeight),
    '--md-max-width': `${typography.maxWidth}px`,
    '--md-h2-bar': headingStyle === 'bar' ? '4px' : '0px',
    '--md-h2-indent': headingStyle === 'bar' ? '12px' : '0px',
    '--md-h2-line': headingStyle === 'line' ? '1px' : '0px',
  };
}

/** El mismo tema con el texto más grande o más pequeño, y las mismas letras por línea. */
export function scaleText(theme: DocumentTheme, percent: number): DocumentTheme {
  if (percent === 100) return theme;
  const { fontSize, maxWidth } = theme.typography;
  const scale = (value: number) => (value * percent) / 100;
  return {
    ...theme,
    typography: { ...theme.typography, fontSize: scale(fontSize), maxWidth: scale(maxWidth) },
  };
}

/** En la zona de escritura el código va sobre el papel, sin su fondo. */
export function editorVariables(theme: DocumentTheme): Record<string, string> {
  const { background, text } = theme.colors;
  return themeVariables({
    ...theme,
    colors: { ...theme.colors, codeBackground: background, codeText: text },
  });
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
export function diagramColors({ colors, typography, design }: DocumentTheme): DiagramColors {
  const { background, text, heading } = colors;
  const accent = design ? text : colors.accent;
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
