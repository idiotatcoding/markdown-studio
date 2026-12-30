import { syntaxTree } from '@codemirror/language';
import { type EditorState, type Extension, type Range } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';
import type { SyntaxNodeRef } from '@lezer/common';
import { hasMod } from '../../navigation/shortcuts';
import { inCode } from '../slashCommands';
import { blocks, blockWidgets } from './blocks';
import { isRevealed, reveal, revealing } from './reveal';
import { calloutTitle, FormulaWidget, ImageWidget, MarkWidget, TaskWidget } from './widgets';

const hidden = Decoration.replace({});
const bullet = Decoration.replace({ widget: new MarkWidget('cm-f-bullet', '\u2022') });
const rule = Decoration.replace({ widget: new MarkWidget('cm-f-rule') });
const link = Decoration.mark({ class: 'cm-f-link' });
const code = Decoration.mark({ class: 'cm-f-code' });
const note = Decoration.mark({ class: 'cm-f-info' });
const line = (className: string) => Decoration.line({ class: className });

/** Ancho de la viñeta con su espacio, en `em`. */
const BULLET = 1.1;

const CALLOUT = /^\[!(note|tip|important|warning|caution)\]\s*$/i;
const WIKI = /\[\[([^[\]|\n]+)(\|[^[\]\n]*)?\]\]/g;
/** Como en `renderer/math.ts`: `$5 y $10` no es una fórmula. */
const MATH = /(?<![\\$])\$(?![\s$])([^$\n]*?[^\s\\$])\$(?![\d$])/g;

/** Las marcas de un trozo visible, sin las de donde se está escribiendo. */
class Painter {
  readonly ranges: Range<Decoration>[] = [];
  private readonly lines = new Set<string>();
  /** Fórmulas en línea: lo que hay dentro no es Markdown. */
  private formulas: { from: number; to: number }[] = [];

  constructor(private readonly state: EditorState) {}

  private add(from: number, to: number, decoration: Decoration): void {
    if (from < to) this.ranges.push(decoration.range(from, to));
  }

  /** Una sustitución no puede pasar de una línea a otra. */
  private replace(from: number, to: number, decoration = hidden): void {
    if (from < to && this.state.doc.lineAt(from).to >= to) this.add(from, to, decoration);
  }

  private onLine(position: number): boolean {
    const { from, to } = this.state.doc.lineAt(position);
    return isRevealed(this.state, from, to);
  }

  /** La marca y los espacios que la separan del texto. */
  private withSpace(to: number): number {
    const { text, from } = this.state.doc.lineAt(to);
    return to + (/^[ \t]*/.exec(text.slice(to - from))?.[0].length ?? 0);
  }

  private eachLine(from: number, to: number, className: string): void {
    const { doc } = this.state;
    for (let position = from; position <= to; ) {
      const { from: start, to: end } = doc.lineAt(position);
      const key = `${start} ${className}`;
      if (!this.lines.has(key)) {
        this.lines.add(key);
        this.ranges.push(line(className).range(start));
      }
      position = end + 1;
    }
  }

  /** Lo que la gramática no conoce: enlaces a documentos y fórmulas en línea. */
  private paintText(from: number, to: number): void {
    const { state } = this;
    const text = state.sliceDoc(from, to);
    for (const { 0: whole, 1: tex = '', index } of text.matchAll(MATH)) {
      const start = from + index;
      const end = start + whole.length;
      if (inCode(state, start + 1) || isRevealed(state, start, end)) continue;
      this.formulas.push({ from: start, to: end });
      this.add(start, end, Decoration.replace({ widget: new FormulaWidget(tex) }));
    }
    for (const { 0: whole, 1: target = '', 2: alias, index } of text.matchAll(WIKI)) {
      const start = from + index;
      const end = start + whole.length;
      if (text[index - 1] === '!' || inCode(state, start + 1)) continue;
      this.add(start, end, link);
      if (isRevealed(state, start, end)) continue;
      this.add(start, start + 2 + (alias && alias.length > 1 ? target.length + 1 : 0), hidden);
      this.add(end - 2 - (alias?.length === 1 ? 1 : 0), end, hidden);
    }
  }

  paint(from: number, to: number): void {
    const { state } = this;
    const { start, shown } = state.field(blocks);
    if (from < start) this.eachLine(from, Math.min(to, start - 1), 'cm-f-properties');
    if (to < start) return;
    this.formulas = [];
    this.paintText(Math.max(from, start), to);
    syntaxTree(state).iterate({
      from: Math.max(from, start),
      to,
      enter: (node) => {
        if (node.name === 'Document') return;
        if (node.from < start) return false;
        if (shown.some((block) => block.from <= node.from && block.to >= node.to)) return false;
        if (this.formulas.some((math) => math.from <= node.from && math.to >= node.to)) return false;
        return this.paintNode(node, Math.max(from, node.from), Math.min(to, node.to));
      },
    });
  }

  /** `from` y `to`: la parte visible del nodo. Devuelve false para no entrar en él. */
  private paintNode(ref: SyntaxNodeRef, from: number, to: number): boolean | undefined {
    const { state } = this;
    const { name } = ref;
    const revealed = () => isRevealed(state, ref.from, ref.to);
    const level = /^(?:ATX|Setext)Heading(\d)$/.exec(name)?.[1];
    if (level) {
      this.eachLine(from, to, `cm-f-h cm-f-h${level}`);
      return;
    }
    switch (name) {
      case 'HeaderMark':
        this.paintHeaderMark(ref);
        return;
      case 'EmphasisMark':
      case 'StrikethroughMark':
      case 'CodeMark': {
        const { parent } = ref.node;
        // Las de un bloque de código van con él.
        if (!parent || parent.name === 'FencedCode') return;
        if (!isRevealed(state, parent.from, parent.to)) this.replace(ref.from, ref.to);
        return;
      }
      case 'InlineCode':
        this.add(ref.from, ref.to, code);
        return;
      case 'Escape':
        if (!revealed()) this.replace(ref.from, ref.from + 1);
        return;
      case 'HorizontalRule':
        if (!this.onLine(ref.from)) this.replace(ref.from, ref.to, rule);
        return;
      case 'ListMark':
        this.paintListMark(ref);
        return;
      case 'TaskMarker':
        this.paintTask(ref);
        return;
      case 'Blockquote':
        this.paintQuote(ref, from, to);
        return;
      case 'QuoteMark':
        if (!this.onLine(ref.from)) {
          this.replace(ref.from, ref.to + (state.sliceDoc(ref.to, ref.to + 1) === ' ' ? 1 : 0));
        }
        return;
      case 'FencedCode':
        this.paintFence(ref, from, to);
        return false;
      case 'CodeBlock':
        this.eachLine(from, to, 'cm-f-pre');
        return false;
      case 'Link':
        this.paintLink(ref);
        return;
      case 'Image':
        this.paintImage(ref);
        return false;
      case 'Autolink':
        this.paintAutolink(ref);
        return false;
      case 'URL':
        if (!/^Link/.test(ref.node.parent?.name ?? '')) this.add(ref.from, ref.to, link);
        return;
      default:
        return;
    }
  }

  private paintHeaderMark(ref: SyntaxNodeRef): void {
    const { state } = this;
    // La raya de debajo de un título se queda: ocultarla dejaría una línea vacía.
    if (ref.node.parent?.name.startsWith('Setext') || this.onLine(ref.from)) return;
    const before = state.sliceDoc(ref.node.parent?.from, ref.from);
    // La de cierre, `## Título ##`, es opcional.
    if (before === '') this.replace(ref.from, this.withSpace(ref.to));
    else this.replace(ref.from - (before.length - before.trimEnd().length), ref.to);
  }

  private paintListMark(ref: SyntaxNodeRef): void {
    const { state } = this;
    const item = ref.node.parent;
    const task = item?.getChild('Task')?.getChild('TaskMarker');
    const { from: start } = state.doc.lineAt(ref.from);
    const numbered = item?.parent?.name !== 'BulletList';
    // Al partirse, la línea sigue debajo del texto y no debajo de la viñeta.
    const mark = numbered ? 0.3 + (ref.to - ref.from) * 0.5 : task ? 1.6 : BULLET;
    const hang = `${((ref.from - start) * 0.27 + mark).toFixed(2)}em`;
    const attributes = { style: `--hang: ${hang}` };
    this.ranges.push(Decoration.line({ class: 'cm-f-item', attributes }).range(start));
    if (numbered) return;
    if (task) {
      if (!isRevealed(state, ref.from, task.to)) this.replace(ref.from, task.from);
    } else if (!isRevealed(state, ref.from, ref.to)) {
      this.replace(ref.from, this.withSpace(ref.to), bullet);
    }
  }

  private paintTask(ref: SyntaxNodeRef): void {
    const { state } = this;
    const mark = ref.node.parent?.parent?.getChild('ListMark');
    if (isRevealed(state, mark?.from ?? ref.from, ref.to)) return;
    const checked = state.sliceDoc(ref.from + 1, ref.to - 1) !== ' ';
    const label = state.sliceDoc(ref.to, state.doc.lineAt(ref.to).to).trim();
    const widget = new TaskWidget(checked, label);
    this.replace(ref.from, this.withSpace(ref.to), Decoration.replace({ widget }));
  }

  private paintQuote(ref: SyntaxNodeRef, from: number, to: number): void {
    const { state } = this;
    // La barra es una sola aunque haya una cita dentro de otra.
    for (let node = ref.node.parent; node; node = node.parent) {
      if (node.name === 'Blockquote') return;
    }
    const first = state.doc.lineAt(ref.from);
    const mark = ref.node.getChild('Paragraph')?.from ?? first.to;
    const kind = CALLOUT.exec(state.sliceDoc(Math.min(mark, first.to), first.to))?.[1]?.toLowerCase();
    this.eachLine(from, to, kind ? `cm-f-quote cm-f-callout cm-f-${kind}` : 'cm-f-quote');
    if (kind && from <= first.to && !this.onLine(first.from)) {
      this.replace(mark, first.to, Decoration.replace({ widget: calloutTitle(kind) }));
    }
  }

  private paintFence(ref: SyntaxNodeRef, from: number, to: number): void {
    const { state } = this;
    this.eachLine(from, to, 'cm-f-pre');
    const info = ref.node.getChild('CodeInfo');
    if (info) this.add(info.from, info.to, note);
    if (isRevealed(state, ref.from, ref.to)) return;
    const [open, close] = ref.node.getChildren('CodeMark');
    if (open && open.from >= from) this.replace(open.from, open.to);
    if (close && close.to <= to) this.replace(close.from, close.to);
  }

  private paintLink(ref: SyntaxNodeRef): void {
    const { node, from, to } = ref;
    const url = node.getChild('URL');
    const [open, close] = node.getChildren('LinkMark');
    // Los de referencia y las notas al pie se quedan como están escritos.
    if (!url || !open || !close) return;
    const title = this.state.sliceDoc(url.from, url.to);
    this.add(from, to, Decoration.mark({ class: 'cm-f-link', attributes: { title } }));
    // Un enlace sin texto no se vería.
    if (open.to === close.from || isRevealed(this.state, from, to)) return;
    this.replace(open.from, open.to);
    this.replace(close.from, to);
  }

  private paintAutolink(ref: SyntaxNodeRef): void {
    const [open, close] = ref.node.getChildren('LinkMark');
    this.add(ref.from, ref.to, link);
    if (open && close && !isRevealed(this.state, ref.from, ref.to)) {
      this.replace(open.from, open.to);
      this.replace(close.from, close.to);
    }
  }

  private paintImage(ref: SyntaxNodeRef): void {
    const { node, from, to } = ref;
    const url = node.getChild('URL');
    const [open, close] = node.getChildren('LinkMark');
    if (!url || !open || !close) return;
    const widget = new ImageWidget(
      this.state.sliceDoc(url.from, url.to),
      this.state.sliceDoc(open.to, close.from),
    );
    // Mientras se edita se siguen viendo las dos cosas: la imagen no aparece y desaparece.
    if (isRevealed(this.state, from, to)) {
      this.ranges.push(Decoration.widget({ widget, side: 1 }).range(to));
    } else this.replace(from, to, Decoration.replace({ widget }));
  }
}

function paint({ state, visibleRanges }: EditorView): DecorationSet {
  const painter = new Painter(state);
  for (const { from, to } of visibleRanges) painter.paint(from, to);
  return Decoration.set(painter.ranges, true);
}

const marks = ViewPlugin.define(
  (view) => {
    const plugin = {
      decorations: paint(view),
      update: ({ docChanged, viewportChanged, state, startState, view: current }: ViewUpdate) => {
        if (
          docChanged ||
          viewportChanged ||
          syntaxTree(state) !== syntaxTree(startState) ||
          state.field(reveal).ranges !== startState.field(reveal, false)?.ranges ||
          state.readOnly !== startState.readOnly
        ) {
          plugin.decorations = paint(current);
        }
      },
    };
    return plugin;
  },
  { decorations: (plugin) => plugin.decorations },
);

/** Con la dirección oculta, `Ctrl` + clic es la forma de abrirla. */
const openLinks = EditorView.domEventHandlers({
  mousedown: (event, view) => {
    const position = hasMod(event) ? view.posAtCoords(event) : null;
    if (position === null) return false;
    let node = syntaxTree(view.state).resolveInner(position, 1);
    while (node.parent && !/^(Link|Autolink|URL)$/.test(node.name)) node = node.parent;
    const url = node.name === 'URL' ? node : node.getChild('URL');
    const address = url && view.state.sliceDoc(url.from, url.to);
    if (!address || !/^(https?:\/\/|mailto:|www\.)/i.test(address)) return false;
    window.open(address.startsWith('www.') ? `https://${address}` : address, '_blank', 'noopener');
    return true;
  },
});

const callouts = Object.fromEntries(
  ['note', 'tip', 'important', 'warning', 'caution'].map((kind) => [
    `.cm-f-${kind}`,
    { '--callout': `var(--callout-${kind})` },
  ]),
);

const appearance = EditorView.theme({
  '.cm-f-h': {
    fontFamily: 'var(--md-heading-font, inherit)',
    fontSynthesisWeight: 'none',
    lineHeight: '1.3',
    color: 'var(--md-heading, inherit)',
    paddingTop: '0.4em',
    paddingBottom: '0.2em',
  },
  '.cm-f-h1': { fontSize: '1.9em' },
  '.cm-f-h2': { fontSize: '1.45em' },
  '.cm-f-h3': { fontSize: '1.2em' },
  '.cm-f-link': {
    color: 'var(--md-link, var(--accent))',
    textDecoration: 'underline',
    textUnderlineOffset: '0.2em',
  },
  '.cm-f-link *': { color: 'inherit' },
  '.cm-f-code': {
    fontFamily: 'var(--font-mono)',
    fontSize: '0.9em',
    padding: '1px 4px',
    borderRadius: '4px',
    backgroundColor: 'color-mix(in srgb, var(--text) 8%, transparent)',
  },
  '.cm-f-code *': { fontSize: 'inherit' },
  '.cm-line.cm-f-item': {
    paddingLeft: 'calc(var(--page-margin) + var(--hang))',
    textIndent: 'calc(-1 * var(--hang))',
  },
  '.cm-f-item *': { textIndent: '0' },
  '.cm-f-bullet': { display: 'inline-block', width: `${BULLET}em` },
  '.cm-f-info': { fontSize: '0.85em' },
  '.cm-f-info, .cm-f-info *': { color: 'var(--text-muted)' },
  '.cm-f-rule': {
    display: 'inline-block',
    width: '100%',
    borderTop: '1px solid currentColor',
    verticalAlign: 'middle',
  },
  '.cm-f-task': {
    width: '18px',
    height: '18px',
    margin: '3px calc(1.6em - 18px) 3px 0',
    fontSize: 'inherit',
    verticalAlign: '-3px',
    accentColor: 'var(--accent)',
    cursor: 'pointer',
  },
  // El relleno de la línea es el margen de la página: la barra se dibuja dentro de él.
  '.cm-f-quote': {
    '--ink': 'var(--bar, var(--md-quote-border))',
    backgroundImage: 'linear-gradient(var(--ink), var(--ink))',
    backgroundRepeat: 'no-repeat',
    backgroundSize: '3px 100%',
    backgroundPosition: 'var(--page-margin) 0',
    borderLeft: '16px solid transparent',
    backgroundOrigin: 'border-box',
  },
  '.cm-f-callout': { '--bar': 'var(--callout)' },
  ...callouts,
  '.cm-f-callout-title': { fontWeight: '700', color: 'var(--callout)' },
  '.cm-f-pre': {
    backgroundImage: 'linear-gradient(var(--code-paper), var(--code-paper))',
    '--code-paper': 'color-mix(in srgb, var(--text) 6%, transparent)',
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'center',
    backgroundSize: 'calc(100% - 2 * var(--page-margin) + 24px) 100%',
  },
  '.cm-f-properties, .cm-f-properties *': {
    fontFamily: 'var(--font-mono)',
    fontSize: '14px',
    fontWeight: '400',
    color: 'var(--text-muted)',
  },
  '.cm-f-image img': { maxWidth: '100%', maxHeight: '70vh', verticalAlign: 'bottom' },
  '.cm-f-table del': { color: 'inherit' },
  '.cm-f-block': {
    padding: '4px var(--page-margin)',
    overflow: 'auto hidden',
    cursor: 'text',
  },
  '.cm-f-table table': { borderCollapse: 'collapse', fontSize: '0.95em' },
  '.cm-f-table :is(th, td)': {
    padding: '6px 12px',
    border: '1px solid var(--md-table-border, var(--border))',
    textAlign: 'left',
    verticalAlign: 'baseline',
  },
});

/** Se escribe viendo el resultado. Las marcas de Markdown aparecen donde está el cursor. */
export const formatted: Extension = [revealing, blockWidgets, marks, openLinks, appearance];
