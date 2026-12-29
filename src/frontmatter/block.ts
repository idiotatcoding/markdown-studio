export interface FrontmatterBlock {
  yaml: string;
  /** Dónde está el YAML en el documento, sin las líneas `---`. */
  from: number;
  to: number;
  /** Donde empieza el resto del documento. */
  end: number;
}

/** Nombre de una propiedad: letras de cualquier idioma, números, `_` y `-`. */
export const PROPERTY_NAME = /^[\p{L}\p{M}\p{N}_-]+$/u;

/**
 * Detrás de los guiones va una propiedad, quizá con comentarios antes, o el cierre. Si no, son dos
 * líneas horizontales.
 */
const OPEN =
  /^---[^\S\n]*\n(?=---[^\S\n]*(?:\n|$)|(?:#[^\n]*\n)*(?:[\p{L}\p{M}\p{N}_-]+|"[^"\n]+"|'[^'\n]+')[^\S\n]*:)/u;

/** Frontmatter del documento. La vista previa oculta lo mismo. */
export function findFrontmatter(text: string): FrontmatterBlock | null {
  const open = OPEN.exec(text);
  if (!open) return null;
  const from = open[0].length;
  const close = /\n---[^\S\n]*(?:\n|$)/g;
  close.lastIndex = from - 1; // Vacío, el cierre va justo después.
  const match = close.exec(text);
  if (!match) return null;
  const to = Math.max(from, match.index);
  return {
    yaml: text.slice(from, to),
    from,
    to,
    end: match.index + match[0].length,
  };
}
