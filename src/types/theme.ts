import type { Sha256 } from './common';

export type ThemePresetId =
  | 'minimal'
  | 'github'
  | 'academic'
  | 'notion'
  | 'things'
  | 'typewriter'
  | 'flexoki'
  | 'solarized'
  | 'sepia'
  | 'editorial'
  | 'latte'
  | 'contrast'
  | 'nord'
  | 'dracula'
  | 'gruvbox'
  | 'tokyo-night'
  | 'mocha'
  | 'dark';

/** `bar`: barra lateral con el color de acento. `line`: línea inferior. */
export type HeadingStyle = 'bar' | 'line' | 'plain';

export interface DocumentTheme {
  id: string;
  nombre: string;
  /** Adorno de los `H2`. */
  headingStyle: HeadingStyle;
  /** `#rrggbb`. Al importar también se admiten `rgb()` y `hsl()`, que se convierten. */
  colors: {
    background: string;
    text: string;
    heading: string;
    link: string;
    accent: string;
    codeBackground: string;
    codeText: string;
    quoteBorder: string;
    tableBorder: string;
  };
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
