import { cleanName } from '../documents/model';
import { sha256 } from '../storage/hash';
import type { DocumentTheme, HeadingStyle, ThemeColors, ThemeDesign, ThemeFile } from '../types';
import { parseColor } from './color';
import { parseFont } from './fonts';

export const MAX_THEME_BYTES = 64 * 1024;
export const LIMITS = {
  fontSize: { min: 10, max: 32, step: 1 },
  lineHeight: { min: 1, max: 3, step: 0.05 },
  maxWidth: { min: 320, max: 1600, step: 10 },
} as const;

export const COLOR_FIELDS = [
  'background',
  'text',
  'heading',
  'link',
  'accent',
  'codeBackground',
  'codeText',
  'quoteBorder',
  'tableBorder',
] as const satisfies readonly (keyof ThemeColors)[];
export const FONT_FIELDS = ['bodyFont', 'headingFont', 'codeFont'] as const;
export const SIZE_FIELDS = ['fontSize', 'lineHeight', 'maxWidth'] as const;
export const HEADING_STYLES: readonly HeadingStyle[] = ['bar', 'line', 'plain'];

export const DESIGNS: readonly ThemeDesign[] = [
  'suizo',
  'grotesco',
  'minimo',
  'imprenta',
  'alternativo',
];

export type ThemeFields = Omit<DocumentTheme, 'id'>;
export type ThemeError =
  | { error: 'too-large' | 'not-a-theme' | 'newer-version' | 'checksum' }
  /** `field` es la ruta del primer dato que falta o no es válido. */
  | { error: 'invalid'; field: string };

const isObject = (value: unknown): value is Partial<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Los colores ya convertidos, o la ruta del primero que falta o no es válido. */
function parseColors(raw: unknown, path: string): ThemeColors | string {
  if (!isObject(raw)) return path;
  const colors: Partial<ThemeColors> = {};
  for (const field of COLOR_FIELDS) {
    const value = raw[field];
    const color = typeof value === 'string' ? parseColor(value) : null;
    if (!color) return `${path}.${field}`;
    colors[field] = color;
  }
  return colors as ThemeColors;
}

/**
 * Valida cada campo de un tema que puede venir de cualquier parte. Los valores salen normalizados,
 * así que se pueden escribir en una hoja de estilos. Lo que no se conoce se descarta.
 */
export function parseTheme(raw: unknown): ThemeFields | ThemeError {
  const invalid = (field: string): ThemeError => ({ error: 'invalid', field });
  if (!isObject(raw)) return invalid('theme');
  const nombre = typeof raw.nombre === 'string' ? cleanName(raw.nombre) : '';
  if (!nombre) return invalid('nombre');
  const headingStyle = HEADING_STYLES.find((style) => style === (raw.headingStyle ?? 'plain'));
  if (!headingStyle) return invalid('headingStyle');
  const design = DESIGNS.find((known) => known === raw.design);
  if (raw.design !== undefined && !design) return invalid('design');
  const colors = parseColors(raw.colors, 'colors');
  if (typeof colors === 'string') return invalid(colors);
  const night = raw.night === undefined ? undefined : parseColors(raw.night, 'night');
  if (typeof night === 'string') return invalid(night);
  if (!isObject(raw.typography)) return invalid('typography');

  const typography: Partial<DocumentTheme['typography']> = {};
  for (const field of FONT_FIELDS) {
    const value = raw.typography[field];
    const font = typeof value === 'string' ? parseFont(value) : null;
    if (!font) return invalid(`typography.${field}`);
    typography[field] = font;
  }
  for (const field of SIZE_FIELDS) {
    const value = raw.typography[field];
    const { min, max } = LIMITS[field];
    if (typeof value !== 'number' || !(value >= min && value <= max)) {
      return invalid(`typography.${field}`);
    }
    typography[field] = value;
  }
  return {
    nombre,
    ...(design ? { design } : {}),
    headingStyle,
    colors,
    ...(night ? { night } : {}),
    typography: typography as DocumentTheme['typography'],
  };
}

export async function parseThemeFile(text: string): Promise<ThemeFields | ThemeError> {
  if (new Blob([text]).size > MAX_THEME_BYTES) return { error: 'too-large' };
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return { error: 'not-a-theme' };
  }
  if (!isObject(file) || file.type !== 'markdown-studio-theme') return { error: 'not-a-theme' };
  if (file.version !== '1.0') return { error: 'newer-version' };
  if (file.checksum !== undefined && file.checksum !== (await sha256(JSON.stringify(file.theme ?? null)))) {
    return { error: 'checksum' };
  }
  return parseTheme(file.theme);
}

export async function serializeTheme({
  nombre,
  design,
  headingStyle,
  colors,
  night,
  typography,
}: DocumentTheme): Promise<string> {
  const theme: ThemeFields = {
    nombre,
    ...(design ? { design } : {}),
    headingStyle,
    colors,
    ...(night ? { night } : {}),
    typography,
  };
  const file: ThemeFile = {
    version: '1.0',
    type: 'markdown-studio-theme',
    checksum: await sha256(JSON.stringify(theme)),
    theme,
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}
