import type { DocumentTheme, HeadingStyle, ThemePresetId } from '../types';
import { FONTS } from './fonts';
import { PRESET_NAMES } from './library';

type Colors = DocumentTheme['colors'];
type Typography = DocumentTheme['typography'];

const preset = (
  id: ThemePresetId,
  headingStyle: HeadingStyle,
  colors: Colors,
  typography: Partial<Typography> = {},
): DocumentTheme => ({
  id,
  nombre: PRESET_NAMES[id],
  headingStyle,
  colors,
  typography: {
    bodyFont: FONTS.system,
    headingFont: FONTS.system,
    codeFont: FONTS.mono,
    fontSize: 16,
    lineHeight: 1.7,
    maxWidth: 760,
    ...typography,
  },
});

export const PRESETS: readonly DocumentTheme[] = [
  preset(
    'minimal',
    'plain',
    {
      background: '#ffffff',
      text: '#333333',
      heading: '#111111',
      link: '#111111',
      accent: '#555555',
      codeBackground: '#f5f5f5',
      codeText: '#333333',
      quoteBorder: '#cccccc',
      tableBorder: '#dddddd',
    },
    { maxWidth: 680, lineHeight: 1.75 },
  ),
  preset(
    'github',
    'line',
    {
      background: '#ffffff',
      text: '#1f2328',
      heading: '#1f2328',
      link: '#0969da',
      accent: '#0969da',
      codeBackground: '#f6f8fa',
      codeText: '#1f2328',
      quoteBorder: '#d1d9e0',
      tableBorder: '#d1d9e0',
    },
    { lineHeight: 1.5, maxWidth: 900 },
  ),
  preset(
    'academic',
    'plain',
    {
      background: '#fffffc',
      text: '#1a1a1a',
      heading: '#000000',
      link: '#7a1f1f',
      accent: '#7a1f1f',
      codeBackground: '#f4f3ee',
      codeText: '#1a1a1a',
      quoteBorder: '#b8b2a2',
      tableBorder: '#8c8778',
    },
    { bodyFont: FONTS.times, headingFont: FONTS.times, fontSize: 18, lineHeight: 1.6, maxWidth: 700 },
  ),
  preset(
    'notion',
    'plain',
    {
      background: '#ffffff',
      text: '#37352f',
      heading: '#37352f',
      link: '#5f5b52',
      accent: '#2f6f9f',
      codeBackground: '#f7f6f3',
      codeText: '#b3322c',
      quoteBorder: '#37352f',
      tableBorder: '#e3e2df',
    },
    { lineHeight: 1.6, maxWidth: 720 },
  ),
  preset('things', 'bar', {
    background: '#ffffff',
    text: '#1c2430',
    heading: '#1c2430',
    link: '#1a62c9',
    accent: '#1d6fe2',
    codeBackground: '#f6f7f9',
    codeText: '#2b3546',
    quoteBorder: '#c9d3e0',
    tableBorder: '#e1e5ea',
  }),
  preset(
    'typewriter',
    'plain',
    {
      background: '#f8f4e9',
      text: '#2e2a24',
      heading: '#1f1b16',
      link: '#8a3324',
      accent: '#8a3324',
      codeBackground: '#eee8d8',
      codeText: '#2e2a24',
      quoteBorder: '#b5a98d',
      tableBorder: '#c9bfa6',
    },
    {
      bodyFont: FONTS.typewriter,
      headingFont: FONTS.typewriter,
      codeFont: FONTS.typewriter,
      lineHeight: 1.8,
      maxWidth: 720,
    },
  ),
  preset(
    'flexoki',
    'line',
    {
      background: '#fffcf0',
      text: '#100f0f',
      heading: '#100f0f',
      link: '#1a6962',
      accent: '#24837b',
      codeBackground: '#f2f0e5',
      codeText: '#403e3c',
      quoteBorder: '#cecdc3',
      tableBorder: '#cecdc3',
    },
    { bodyFont: FONTS.serif, headingFont: FONTS.serif, fontSize: 17 },
  ),
  preset('nord', 'bar', {
    background: '#2e3440',
    text: '#d8dee9',
    heading: '#eceff4',
    link: '#88c0d0',
    accent: '#88c0d0',
    codeBackground: '#3b4252',
    codeText: '#e5e9f0',
    quoteBorder: '#81a1c1',
    tableBorder: '#4c566a',
  }),
  preset('dark', 'bar', {
    background: '#1b2432',
    text: '#e6ebf2',
    heading: '#f3f6fa',
    link: '#82b4ff',
    accent: '#6ba6ff',
    codeBackground: '#212c3c',
    codeText: '#e6ebf2',
    quoteBorder: '#4a5d7d',
    tableBorder: '#34425a',
  }),
];

/** Tema de un documento. Si se eliminó o no está en este dispositivo, se usa Things. */
export function resolveTheme(id: string, custom: readonly DocumentTheme[]): DocumentTheme {
  const find = (wanted: string) =>
    PRESETS.find((theme) => theme.id === wanted) ?? custom.find((theme) => theme.id === wanted);
  return find(id) ?? (find('things') as DocumentTheme);
}
