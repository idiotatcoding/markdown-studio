import type { DocumentTheme, ThemePresetId } from '../types';
import { FONTS } from './fonts';
import { currentThemeId, PRESET_NAMES } from './library';

/** Un color por línea: así se compara cada paleta de un vistazo. */
const preset = (
  id: ThemePresetId,
  colors: DocumentTheme['colors'],
  typography: DocumentTheme['typography'],
): DocumentTheme => ({
  id,
  nombre: PRESET_NAMES[id],
  design: id,
  headingStyle: 'plain',
  colors,
  typography,
});

export const PRESETS: readonly DocumentTheme[] = [
  // Señalización del metro: placa esmaltada, línea y estaciones.
  preset(
    'anden',
    {
      background: '#ffffff',
      text: '#1b2126',
      heading: '#0b0f12',
      link: '#00694b',
      accent: '#007a58',
      codeBackground: '#14191d',
      codeText: '#f3f5f4',
      quoteBorder: '#007a58',
      tableBorder: '#c3cbc8',
    },
    {
      bodyFont: FONTS.overpass,
      headingFont: FONTS.overpass,
      codeFont: FONTS.overpassMono,
      fontSize: 17,
      lineHeight: 1.65,
      maxWidth: 740,
    },
  ),
  // Primeros libros impresos: tinta negra y rúbricas en bermellón.
  preset(
    'rubrica',
    {
      background: '#fbfbf8',
      text: '#211d1a',
      heading: '#15110f',
      link: '#a32a14',
      accent: '#c2331a',
      codeBackground: '#f1f0ea',
      codeText: '#3a322c',
      quoteBorder: '#c2331a',
      tableBorder: '#cfc9bf',
    },
    {
      bodyFont: FONTS.garamond,
      headingFont: FONTS.fell,
      codeFont: FONTS.sometype,
      fontSize: 20,
      lineHeight: 1.55,
      maxWidth: 660,
    },
  ),
  // Risografía: dos tintas, tramas de puntos y un registro que no casa del todo.
  preset(
    'bitono',
    {
      background: '#f2f3f1',
      text: '#20307f',
      heading: '#1c2a86',
      link: '#1c2a86',
      accent: '#ef3e8c',
      codeBackground: '#fbd9e6',
      codeText: '#1c2a86',
      quoteBorder: '#ef3e8c',
      tableBorder: '#1c2a86',
    },
    {
      bodyFont: FONTS.familjen,
      headingFont: FONTS.bricolage,
      codeFont: FONTS.sometype,
      fontSize: 18,
      lineHeight: 1.55,
      maxWidth: 720,
    },
  ),
  // Copia heliográfica de un plano: azul de Prusia, cajetín y cotas.
  preset(
    'cianotipo',
    {
      background: '#123a6b',
      text: '#dfeaf5',
      heading: '#ffffff',
      link: '#ffffff',
      accent: '#a9d3f5',
      codeBackground: '#0c2b52',
      codeText: '#e6f1fb',
      quoteBorder: '#a9d3f5',
      tableBorder: '#6f97c2',
    },
    {
      bodyFont: FONTS.b612,
      headingFont: FONTS.martian,
      codeFont: FONTS.martian,
      fontSize: 15,
      lineHeight: 1.75,
      maxWidth: 780,
    },
  ),
  // Cuarto oscuro: luz roja de seguridad, película y lápiz graso.
  preset(
    'revelado',
    {
      background: '#1b0d0b',
      text: '#eccbbd',
      heading: '#ffd9c4',
      link: '#ff9a7a',
      accent: '#ff4b2b',
      codeBackground: '#2a1411',
      codeText: '#f3d3c5',
      quoteBorder: '#ff4b2b',
      tableBorder: '#6b352b',
    },
    {
      bodyFont: FONTS.piazzolla,
      headingFont: FONTS.piazzolla,
      codeFont: FONTS.sometype,
      fontSize: 18,
      lineHeight: 1.65,
      maxWidth: 700,
    },
  ),
];

/**
 * Tema de un documento. Uno retirado se muestra con su sucesor, y uno que se eliminó o que no está
 * en este dispositivo, con el de por defecto.
 */
export function resolveTheme(id: string, custom: readonly DocumentTheme[]): DocumentTheme {
  const known = currentThemeId(id, custom);
  return [...PRESETS, ...custom].find((theme) => theme.id === known) as DocumentTheme;
}
