import type { Sha256 } from './common';

/** Estructura de un tema: composición, adornos y tablas. Está en `themes/designs`. */
export type ThemeDesign = 'suizo' | 'grotesco' | 'minimo' | 'imprenta' | 'alternativo';

/** Cada tema de serie tiene su propia estructura. */
export type ThemePresetId = ThemeDesign;

/** `bar`: barra lateral con el color de acento. `line`: línea inferior. */
export type HeadingStyle = 'bar' | 'line' | 'plain';

/** `#rrggbb`. Al importar también se admiten `rgb()` y `hsl()`, que se convierten. */
export interface ThemeColors {
  background: string;
  text: string;
  heading: string;
  link: string;
  accent: string;
  codeBackground: string;
  codeText: string;
  quoteBorder: string;
  tableBorder: string;
}

export interface DocumentTheme {
  id: string;
  nombre: string;
  /** Sin ella, el documento tiene la composición básica de `document.css`. */
  design?: ThemeDesign;
  /** Adorno de los `H2`. Solo se usa sin `design`. */
  headingStyle: HeadingStyle;
  colors: ThemeColors;
  /** Con el tema oscuro de la aplicación. Sin ella, los colores no cambian de noche. */
  night?: ThemeColors;
  typography: {
    bodyFont: string;
    headingFont: string;
    codeFont: string;
    /** px */
    fontSize: number;
    lineHeight: number;
    /** px */
    maxWidth: number;
  };
}

/** Archivo de tema importable: 64 KB como máximo. El `id` es de cada dispositivo y no viaja. */
export interface ThemeFile {
  version: '1.0';
  type: 'markdown-studio-theme';
  /** De `JSON.stringify(theme)`. */
  checksum?: Sha256;
  theme: Omit<DocumentTheme, 'id'>;
}
