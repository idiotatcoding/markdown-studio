/** Solo fuentes del sistema: la CSP y el archivo exportado no cargan nada de fuera. */
export const FONTS = {
  system: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  humanist: "Optima, Candara, 'Noto Sans', 'Segoe UI', sans-serif",
  geometric: "'Avenir Next', Avenir, Montserrat, 'Century Gothic', 'Segoe UI', sans-serif",
  serif: "Charter, 'Bitstream Charter', Cambria, Georgia, serif",
  oldStyle: "'Iowan Old Style', 'Palatino Linotype', Palatino, 'Book Antiqua', serif",
  times: "'Times New Roman', Times, 'Liberation Serif', serif",
  mono: "ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace",
  typewriter: "'Courier Prime', 'Courier New', Courier, 'Liberation Mono', monospace",
} as const;

export type FontId = keyof typeof FONTS;

const FAMILY = /^(?:[\p{L}_-][\p{L}\p{N} _-]*|'[\p{L}\p{N} _.-]+'|"[\p{L}\p{N} _.-]+")$/u;

/** Lista de nombres de fuente. Sin funciones ni signos con los que se pudiera salir de la propiedad. */
export function parseFont(raw: string): string | null {
  if (raw.length > 200) return null;
  const families = raw.split(',').map((family) => family.trim());
  return families.every((family) => FAMILY.test(family)) ? families.join(', ') : null;
}
