export interface FrontmatterBlock {
  yaml: string;
  /** Dónde está el YAML en el documento, sin las líneas `---`. */
  from: number;
  to: number;
  /** Donde empieza el resto del documento. */
  end: number;
}

/** Frontmatter del documento, con la misma regla que lo oculta en la vista previa. */
export function findFrontmatter(text: string): FrontmatterBlock | null {
  const open = /^---[^\S\n]*\n(?=[\w-]+[^\S\n]*:)/.exec(text);
  if (!open) return null;
  const from = open[0].length;
  const close = /\n---[^\S\n]*(?:\n|$)/g;
  close.lastIndex = from;
  const match = close.exec(text);
  if (!match) return null;
  return {
    yaml: text.slice(from, match.index),
    from,
    to: match.index,
    end: match.index + match[0].length,
  };
}
