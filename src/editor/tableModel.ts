import { syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';

export type Align = 'left' | 'center' | 'right' | null;

export interface Table {
  from: number;
  to: number;
  /** Lo que hay delante de cada fila: la sangría o las marcas de una cita. */
  prefix: string;
  /** La primera es la cabecera. Todas tienen las mismas celdas. */
  rows: string[][];
  aligns: Align[];
}

export interface Cell {
  row: number;
  column: number;
}

interface CellRange {
  from: number;
  to: number;
}

/** Las columnas más anchas no se rellenan: una celda larga llenaría las demás de espacios. */
const MAX_PADDING = 40;
/** Ideogramas y similares, que ocupan el doble. */
const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/gu;

/** Dónde está cada celda dentro de la fila, sin los espacios de alrededor. */
export function cellRanges(row: string): CellRange[] {
  const bars = [...row.matchAll(/\\.|\|/g)].filter(([text]) => text === '|').map(({ index }) => index);
  const start = /^\s*\|/.test(row) ? (bars.shift() ?? 0) + 1 : 0;
  const edges = [...bars, row.length];
  // Después de la última barra no hay otra celda.
  if (bars.length > 0 && row.slice((bars.at(-1) ?? 0) + 1).trim() === '') edges.pop();
  let from = start;
  return edges.map((to) => {
    const text = row.slice(from, to);
    const left = text.length - text.trimStart().length;
    // En una celda vacía se escribe después del primer espacio.
    const range =
      text.trim() === ''
        ? { from: from + Math.min(1, text.length), to: from + Math.min(1, text.length) }
        : { from: from + left, to: from + text.trimEnd().length };
    from = to + 1;
    return range;
  });
}

const cellsOf = (row: string): string[] =>
  cellRanges(row).map(({ from, to }) => row.slice(from, to));

function alignOf(cell: string): Align {
  if (/^:-*:$/.test(cell)) return 'center';
  if (cell.startsWith(':')) return 'left';
  return cell.endsWith(':') ? 'right' : null;
}

/** Tabla que ocupa `from`-`to`, según el árbol de sintaxis. */
export function readTable(state: EditorState, from: number, to: number): Table {
  const first = state.doc.lineAt(from);
  const prefix = first.text.slice(0, from - first.from);
  const lines: string[] = [];
  for (let { number } = first; number <= state.doc.lineAt(to).number; number++) {
    const { text } = state.doc.line(number);
    lines.push(text.slice(prefixLength(text, prefix)));
  }
  const [header = '', marks = '', ...body] = lines;
  const titles = cellsOf(header);
  const fit = (cells: string[]) => titles.map((_title, column) => cells[column] ?? '');
  return {
    from,
    to,
    prefix,
    rows: [titles, ...body.map((row) => fit(cellsOf(row)))],
    aligns: fit(cellsOf(marks)).map(alignOf),
  };
}

/** En las filas siguientes, las marcas de la cita pueden llevar otros espacios. */
function prefixLength(text: string, prefix: string): number {
  if (text.startsWith(prefix)) return prefix.length;
  return (prefix.includes('>') ? /^[\s>]*/ : /^\s*/).exec(text)?.[0].length ?? 0;
}

/** Tabla en la que está una posición, o null. */
export function tableAt(state: EditorState, position: number): Table | null {
  for (const side of [-1, 1] as const) {
    let node = syntaxTree(state).resolveInner(position, side);
    while (node.name !== 'Table' && node.parent) node = node.parent;
    if (node.name === 'Table') return readTable(state, node.from, node.to);
  }
  return null;
}

/** Celda en la que está una posición. La fila de guiones cuenta como la cabecera. */
export function cellAt(state: EditorState, table: Table, position: number): Cell {
  const line = state.doc.lineAt(position);
  const index = line.number - state.doc.lineAt(table.from).number;
  const start = line.from + prefixLength(line.text, table.prefix);
  const ranges = cellRanges(state.sliceDoc(start, line.to));
  const found = ranges.findIndex(({ to }) => position <= start + to);
  const last = table.aligns.length - 1;
  return {
    row: Math.max(0, index - 1),
    column: Math.min(last, found === -1 ? last : found),
  };
}

const widthOf = (text: string): number =>
  Array.from(text).length + (text.match(WIDE)?.length ?? 0);

const MARKS: Record<'left' | 'center' | 'right', [string, string]> = {
  left: [':', ''],
  center: [':', ':'],
  right: ['', ':'],
};

/** La tabla con las columnas alineadas, y dónde ha quedado cada celda dentro del texto. */
export function writeTable({ prefix, rows, aligns }: Table): {
  text: string;
  rangeOf: (cell: Cell) => CellRange;
} {
  const widths = aligns.map((_align, column) =>
    Math.max(3, ...rows.map((row) => widthOf(row[column] ?? '')).filter((width) => width <= MAX_PADDING)),
  );
  const ranges: CellRange[][] = [];
  let text = '';
  const write = (cells: string[]): CellRange[] => {
    text += '|';
    const found = cells.map((cell, column) => {
      const from = text.length + 1;
      text += ` ${cell}${' '.repeat(Math.max(0, (widths[column] ?? 0) - widthOf(cell)))} |`;
      return { from, to: from + cell.length };
    });
    return found;
  };
  rows.forEach((row, index) => {
    if (index > 0) text += `\n${prefix}`;
    ranges.push(write(row));
    if (index > 0) return;
    text += `\n${prefix}`;
    write(
      aligns.map((align, column) => {
        const [before, after] = align ? MARKS[align] : ['', ''];
        return before + '-'.repeat((widths[column] ?? 3) - before.length - after.length) + after;
      }),
    );
  });
  return { text, rangeOf: ({ row, column }) => ranges[row]?.[column] ?? { from: 0, to: 0 } };
}
