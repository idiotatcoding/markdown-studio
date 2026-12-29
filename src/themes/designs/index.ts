import type { ThemeDesign } from '../../types';
import anden from './anden.css?inline';
import bitono from './bitono.css?inline';
import cianotipo from './cianotipo.css?inline';
import revelado from './revelado.css?inline';
import rubrica from './rubrica.css?inline';

/** Hoja de cada estructura. Todo cuelga de `[data-design]`, así que pueden convivir en la página. */
export const DESIGN_CSS: Record<ThemeDesign, string> = {
  anden,
  rubrica,
  bitono,
  cianotipo,
  revelado,
};
