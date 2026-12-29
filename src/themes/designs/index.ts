import type { ThemeDesign } from '../../types';
import alternativo from './alternativo.css?inline';
import grotesco from './grotesco.css?inline';
import imprenta from './imprenta.css?inline';
import minimo from './minimo.css?inline';
import suizo from './suizo.css?inline';

/** Hoja de cada estructura. Todo cuelga de `[data-design]`, así que pueden convivir en la página. */
export const DESIGN_CSS: Record<ThemeDesign, string> = {
  suizo,
  grotesco,
  minimo,
  imprenta,
  alternativo,
};
