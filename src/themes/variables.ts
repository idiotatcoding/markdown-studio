import type { DocumentTheme } from '../types';
import { isDark, mix, readable } from './color';

/** Colores del código y de los avisos. `readable` los ajusta al fondo de cada tema. */
const LIGHT = {
  keyword: '#8a2da8',
  string: '#1b6b3a',
  number: '#9a4a00',
  type: '#0f6674',
  name: '#1552ad',
  warning: '#8a4b00',
  danger: '#b3261e',
  focus: '#1d6fe2',
};
const DARK: typeof LIGHT = {
  keyword: '#d9a5f2',
  string: '#8fd6a8',
  number: '#f2b880',
  type: '#7fd3e0',
  name: '#8fbcff',
  warning: '#ffc266',
  danger: '#ffa39c',
  focus: '#6ba6ff',
};

/**
 * Variables de CSS de un tema. Redefinen las de la aplicación dentro de la vista previa, así que
 * los controles que hay en ella también siguen al documento.
 */
export function themeVariables({
  colors,
  typography,
  headingStyle,
}: DocumentTheme): Record<string, string> {
  const { background, text, codeBackground } = colors;
  const page = isDark(background) ? DARK : LIGHT;
  const code = isDark(codeBackground) ? DARK : LIGHT;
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
    '--accent-soft': mix(background, colors.accent, 0.14),
    '--focus': readable(page.focus, background, 3),
    '--warning': callout(page.warning),
    '--callout-note': callout(page.name),
    '--callout-tip': callout(page.string),
    '--callout-important': callout(page.keyword),
    '--callout-warning': callout(page.warning),
    '--callout-caution': callout(page.danger),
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
