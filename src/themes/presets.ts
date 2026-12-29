import type { DocumentTheme, ThemeColors, ThemePresetId } from '../types';
import { FONTS } from './fonts';
import { currentThemeId, PRESET_NAMES } from './library';

/** Un color por línea: así se compara cada paleta de un vistazo. */
const preset = (
  id: ThemePresetId,
  colors: ThemeColors,
  night: ThemeColors,
  typography: DocumentTheme['typography'],
): DocumentTheme => ({
  id,
  nombre: PRESET_NAMES[id],
  design: id,
  headingStyle: 'plain',
  colors,
  night,
  typography,
});

export const PRESETS: readonly DocumentTheme[] = [
  // Cuaderno suizo: retícula de dos columnas, una sola familia y el rojo justo.
  preset(
    'suizo',
    {
      background: '#ffffff',
      text: '#111111',
      heading: '#111111',
      link: '#e0001b',
      accent: '#e0001b',
      codeBackground: '#f2f2f2',
      codeText: '#111111',
      quoteBorder: '#111111',
      tableBorder: '#111111',
    },
    {
      background: '#121212',
      text: '#ededed',
      heading: '#ededed',
      link: '#ff5a4f',
      accent: '#ff5a4f',
      codeBackground: '#1f1f1f',
      codeText: '#ededed',
      quoteBorder: '#ededed',
      tableBorder: '#ededed',
    },
    {
      bodyFont: FONTS.hanken,
      headingFont: FONTS.hanken,
      codeFont: FONTS.jetbrains,
      fontSize: 17,
      lineHeight: 1.4,
      maxWidth: 760,
    },
  ),
  // Grotesca condensada muy grande y texto con remates, en tinta sobre gris.
  preset(
    'grotesco',
    {
      background: '#e9e9e6',
      text: '#0c0c0c',
      heading: '#0c0c0c',
      link: '#0c0c0c',
      accent: '#0c0c0c',
      codeBackground: '#dcdcd8',
      codeText: '#0c0c0c',
      quoteBorder: '#0c0c0c',
      tableBorder: '#0c0c0c',
    },
    {
      background: '#0c0c0c',
      text: '#e9e9e6',
      heading: '#e9e9e6',
      link: '#e9e9e6',
      accent: '#e9e9e6',
      codeBackground: '#1c1c1b',
      codeText: '#e9e9e6',
      quoteBorder: '#e9e9e6',
      tableBorder: '#e9e9e6',
    },
    {
      bodyFont: FONTS.sourceSerif,
      headingFont: FONTS.specialGothic,
      codeFont: FONTS.dmMono,
      fontSize: 19,
      lineHeight: 1.55,
      maxWidth: 620,
    },
  ),
  // Solo tamaño, finura y aire: ni un filete ni un color.
  preset(
    'minimo',
    {
      background: '#ffffff',
      text: '#141414',
      heading: '#141414',
      link: '#141414',
      accent: '#141414',
      codeBackground: '#ffffff',
      codeText: '#141414',
      quoteBorder: '#141414',
      tableBorder: '#141414',
    },
    {
      background: '#141414',
      text: '#ececec',
      heading: '#ececec',
      link: '#ececec',
      accent: '#ececec',
      codeBackground: '#141414',
      codeText: '#ececec',
      quoteBorder: '#ececec',
      tableBorder: '#ececec',
    },
    {
      bodyFont: FONTS.mona,
      headingFont: FONTS.mona,
      codeFont: FONTS.jetbrains,
      fontSize: 17,
      lineHeight: 1.65,
      maxWidth: 600,
    },
  ),
  // Periódico: cabecera entre filetes, entradilla en cursiva y dos columnas.
  preset(
    'imprenta',
    {
      background: '#f4f3ef',
      text: '#161513',
      heading: '#161513',
      link: '#161513',
      accent: '#161513',
      codeBackground: '#f4f3ef',
      codeText: '#161513',
      quoteBorder: '#161513',
      tableBorder: '#161513',
    },
    {
      background: '#171614',
      text: '#e4e1da',
      heading: '#e4e1da',
      link: '#e4e1da',
      accent: '#e4e1da',
      codeBackground: '#171614',
      codeText: '#e4e1da',
      quoteBorder: '#b9b5ac',
      tableBorder: '#b9b5ac',
    },
    {
      bodyFont: FONTS.stix,
      headingFont: FONTS.notoDisplay,
      codeFont: FONTS.typewriter,
      fontSize: 17,
      lineHeight: 1.45,
      maxWidth: 680,
    },
  ),
  // Fanzine: tiras recortadas, rotulador y máquina de escribir, a una tinta y fotocopiado.
  preset(
    'alternativo',
    {
      background: '#f5f5f3',
      text: '#0e0e0e',
      heading: '#0e0e0e',
      link: '#0e0e0e',
      accent: '#0e0e0e',
      codeBackground: '#0e0e0e',
      codeText: '#f5f5f3',
      quoteBorder: '#0e0e0e',
      tableBorder: '#0e0e0e',
    },
    {
      background: '#0e0e0e',
      text: '#f0f0ee',
      heading: '#f0f0ee',
      link: '#f0f0ee',
      accent: '#f0f0ee',
      codeBackground: '#f0f0ee',
      codeText: '#0e0e0e',
      quoteBorder: '#f0f0ee',
      tableBorder: '#f0f0ee',
    },
    {
      bodyFont: FONTS.typewriter,
      headingFont: FONTS.anton,
      codeFont: FONTS.typewriter,
      fontSize: 17,
      lineHeight: 1.6,
      maxWidth: 600,
    },
  ),
];

/** El tema con los colores que tocan: los de noche, si los tiene y la aplicación está en oscuro. */
export const themeAt = (theme: DocumentTheme, dark: boolean): DocumentTheme =>
  dark && theme.night ? { ...theme, colors: theme.night } : theme;

/**
 * Tema de un documento. Uno retirado se muestra con su sucesor, y uno que se eliminó o que no está
 * en este dispositivo, con el de por defecto.
 */
export function resolveTheme(id: string, custom: readonly DocumentTheme[]): DocumentTheme {
  const known = currentThemeId(id, custom);
  return [...PRESETS, ...custom].find((theme) => theme.id === known) as DocumentTheme;
}
