import type { Sha256 } from './common';

export type ThemePresetId =
  | 'minimal'
  | 'github'
  | 'academic'
  | 'notion'
  | 'things'
  | 'typewriter'
  | 'flexoki'
  | 'nord'
  | 'dark';

export interface DocumentTheme {
  id: string;
  nombre: string;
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

/** Archivo de tema importable: 64 KB como máximo. */
export interface ThemeFile {
  version: '1.0';
  type: 'markdown-studio-theme';
  checksum?: Sha256;
  theme: DocumentTheme;
}
