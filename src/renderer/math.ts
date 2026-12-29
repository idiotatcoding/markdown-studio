import type { MarkdownIt } from 'markdown-it';

/** Posición del siguiente `marker` sin escapar, o -1. */
function findClosing(text: string, marker: string, from: number): number {
  let at = text.indexOf(marker, from);
  while (at > 0 && text[at - 1] === '\\') at = text.indexOf(marker, at + 1);
  return at;
}

/**
 * `$...$` en línea y `$$...$$` en bloque. Solo reconoce la fórmula: KaTeX la dibuja en el hilo
 * principal. Como en Pandoc, `$5 y $10` no es una fórmula.
 */
export function math(md: MarkdownIt): void {
  md.inline.ruler.after('escape', 'math_inline', (state, silent) => {
    const { src, pos } = state;
    if (src[pos] !== '$') return false;
    const marker = src[pos + 1] === '$' ? '$$' : '$';
    const start = pos + marker.length;
    const end = findClosing(src, marker, start);
    if (end <= start || end + marker.length > state.posMax) return false;
    if (marker === '$' && (/\s/.test(src[start] ?? '') || /\s/.test(src[end - 1] ?? ''))) return false;
    if (marker === '$' && /\d/.test(src[end + 1] ?? '')) return false;
    if (!silent) {
      const token = state.push(marker === '$' ? 'math_inline' : 'math_display', '', 0);
      token.content = src.slice(start, end);
    }
    state.pos = end + marker.length;
    return true;
  });

  md.block.ruler.before(
    'fence',
    'math_block',
    (state, startLine, endLine, silent) => {
      const lineText = (line: number) =>
        state.src.slice((state.bMarks[line] ?? 0) + (state.tShift[line] ?? 0), state.eMarks[line]);
      const indent = (line: number) => (state.sCount[line] ?? 0) - state.blkIndent;
      const first = lineText(startLine);
      if (indent(startLine) >= 4 || !first.startsWith('$$')) return false;

      let line = startLine;
      let text = first.slice(2).trimEnd();
      const lines: string[] = [];
      // Sin cierre no es una fórmula: al escribir `$$` no desaparece el resto del documento.
      while (!text.endsWith('$$')) {
        lines.push(text);
        line++;
        if (line >= endLine || (indent(line) < 0 && !state.isEmpty(line))) return false;
        text = lineText(line).trimEnd();
      }
      lines.push(text.slice(0, -2));
      const content = lines.join('\n').trim();
      if (content === '' || (line === startLine && content.includes('$$'))) return false;
      if (silent) return true;

      const token = state.push('math_block', '', 0);
      token.content = content;
      token.map = [startLine, line + 1];
      state.line = line + 1;
      return true;
    },
    { alt: ['paragraph', 'blockquote', 'list'] },
  );
}
