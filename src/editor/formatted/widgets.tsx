import { syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';
import { type EditorView, WidgetType } from '@codemirror/view';
import type { SyntaxNode } from '@lezer/common';
import type { ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { dictionaries } from '../../i18n';
import { showBrokenImage } from '../../preview/brokenImage';
import { Formula } from '../../preview/widgets';
import { getPreferences } from '../../state/preferences';
import { assetUrl } from '../../storage/assets';
import type { CalloutKind } from '../../types';
import { cellRanges, readTable } from '../tableModel';
import { ThemedDiagram } from './ThemedDiagram';

const t = () => dictionaries[getPreferences().locale];

function element(tag: string, className: string, text = ''): HTMLElement {
  const created = document.createElement(tag);
  created.className = className;
  created.textContent = text;
  return created;
}

/** Texto que sustituye a unas marcas: la viñeta, el nombre de un aviso o una línea. */
export class MarkWidget extends WidgetType {
  constructor(
    private readonly className: string,
    private readonly text = '',
  ) {
    super();
  }
  override eq(other: MarkWidget): boolean {
    return other.className === this.className && other.text === this.text;
  }
  toDOM(): HTMLElement {
    return element('span', this.className, this.text);
  }
}

export const calloutTitle = (kind: string): MarkWidget =>
  new MarkWidget('cm-f-callout-title', t().callouts[kind as CalloutKind]);

export class TaskWidget extends WidgetType {
  constructor(
    private readonly checked: boolean,
    private readonly label: string,
  ) {
    super();
  }
  override eq(other: TaskWidget): boolean {
    return other.checked === this.checked && other.label === this.label;
  }
  toDOM(view: EditorView): HTMLElement {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'cm-f-task';
    box.checked = this.checked;
    box.disabled = view.state.readOnly;
    box.setAttribute('aria-label', this.label);
    // El clic no lleva el cursor a la casilla: volvería a verse como texto.
    box.addEventListener('mousedown', (event) => {
      event.preventDefault();
    });
    box.addEventListener('change', () => {
      const from = view.posAtDOM(box) + 1;
      view.dispatch({
        changes: { from, to: from + 1, insert: box.checked ? 'x' : ' ' },
        userEvent: 'input.task',
      });
    });
    return box;
  }
}

/** Avisa a CodeMirror de los cambios de alto que no vienen del texto. */
const observers = new WeakMap<HTMLElement, ResizeObserver>();
function measure(dom: HTMLElement, view: EditorView): void {
  const observer = new ResizeObserver(() => {
    view.requestMeasure();
  });
  observer.observe(dom);
  observers.set(dom, observer);
}

export class ImageWidget extends WidgetType {
  constructor(
    private readonly url: string,
    private readonly alt: string,
  ) {
    super();
  }
  override eq(other: ImageWidget): boolean {
    return other.url === this.url && other.alt === this.alt;
  }
  toDOM(view: EditorView): HTMLElement {
    const frame = element('span', 'cm-f-image');
    const image = document.createElement('img');
    image.alt = this.alt;
    frame.append(image);
    const fail = () => {
      if (image.isConnected || frame.contains(image)) showBrokenImage(image, t());
    };
    image.addEventListener('error', fail);
    const id = /^asset:([\w-]+)$/.exec(this.url)?.[1];
    if (id) {
      assetUrl(id).then((url) => {
        if (url) image.src = url;
        else fail();
      }, fail);
    } else if (/^(https?:|data:image\/)/i.test(this.url)) image.src = this.url;
    else fail();
    measure(frame, view);
    return frame;
  }
  override destroy(dom: HTMLElement): void {
    observers.get(dom)?.disconnect();
  }
  // Al pulsarla, el cursor va a su texto.
  override ignoreEvent(): boolean {
    return false;
  }
}

/** Bloque que se ve ya terminado. Al pulsarlo se edita su texto. */
abstract class BlockWidget extends WidgetType {
  protected constructor(readonly source: string) {
    super();
  }
  override eq(other: BlockWidget): boolean {
    return other.constructor === this.constructor && other.source === this.source;
  }
  protected frame(view: EditorView): HTMLElement {
    const dom = element('div', 'cm-f-block');
    dom.addEventListener('mousedown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const cell = (event.target as Element).closest<HTMLElement>('[data-at]');
      const start = view.posAtDOM(dom);
      // Sin celda, detrás de la primera línea, que solo tiene marcas.
      const inside = cell ? Number(cell.dataset.at) : this.source.indexOf('\n') + 1;
      view.dispatch({ selection: { anchor: start + inside }, scrollIntoView: true });
      view.focus();
    });
    measure(dom, view);
    return dom;
  }
  override destroy(dom: HTMLElement): void {
    observers.get(dom)?.disconnect();
  }
}

/** Texto de una celda con su formato. Solo crea elementos y texto: no interpreta HTML. */
function fill(state: EditorState, node: SyntaxNode, parent: HTMLElement): void {
  let position = node.from;
  const write = (to: number) => {
    if (to > position) parent.append(state.sliceDoc(position, to));
    position = Math.max(position, to);
  };
  for (let child = node.firstChild; child; child = child.nextSibling) {
    write(child.from);
    position = child.to;
    append(state, child, parent);
  }
  write(node.to);
}

const TAGS: Partial<Record<string, string>> = {
  StrongEmphasis: 'strong',
  Emphasis: 'em',
  Strikethrough: 'del',
  InlineCode: 'code',
};

function append(state: EditorState, node: SyntaxNode, parent: HTMLElement): void {
  const { name, from, to } = node;
  if (/Mark$/.test(name)) return;
  const tag = TAGS[name];
  if (tag) {
    const child = document.createElement(tag);
    if (tag === 'code') child.className = 'cm-f-code';
    fill(state, node, child);
    parent.append(child);
  } else if (name === 'Escape') parent.append(state.sliceDoc(from + 1, to));
  else if (name === 'Link' && node.getChild('URL')) {
    const child = element('span', 'cm-f-link');
    const [open, close] = node.getChildren('LinkMark');
    child.textContent = state.sliceDoc(open?.to ?? from, close?.from ?? to);
    parent.append(child);
  } else if (name === 'URL') parent.append(element('span', 'cm-f-link', state.sliceDoc(from, to)));
  else parent.append(state.sliceDoc(from, to));
}

export class TableWidget extends BlockWidget {
  constructor(
    source: string,
    /** Con el que se ha creado: solo se usa para dibujarla. */
    private readonly state: EditorState,
    private readonly from: number,
  ) {
    super(source);
  }
  override get estimatedHeight(): number {
    return (this.source.split('\n').length - 1) * 44;
  }
  toDOM(view: EditorView): HTMLElement {
    const { state, from } = this;
    const { aligns } = readTable(state, from, from + this.source.length);
    const table = document.createElement('table');
    this.source.split('\n').forEach((text, index) => {
      if (index === 1) return; // La fila de guiones.
      const line = state.doc.line(state.doc.lineAt(from).number + index);
      const row = table.appendChild(document.createElement('tr'));
      const ranges = cellRanges(text);
      aligns.forEach((align, column) => {
        const cell = row.appendChild(document.createElement(index === 0 ? 'th' : 'td'));
        if (align) cell.style.textAlign = align;
        const range = ranges[column];
        if (!range) return;
        const start = line.from + range.from;
        cell.dataset.at = String(start - from);
        const node = syntaxTree(state).resolveInner(start, 1);
        let found: SyntaxNode | null = node;
        while (found && found.name !== 'TableCell') found = found.parent;
        if (found?.from === start) fill(state, found, cell);
        else cell.textContent = text.slice(range.from, range.to);
      });
    });
    const dom = this.frame(view);
    dom.classList.add('cm-f-table');
    dom.append(table);
    return dom;
  }
}

/** Lo que ya sabe dibujar la vista previa: las fórmulas y los diagramas. */
const roots = new WeakMap<HTMLElement, Root>();
function mount(dom: HTMLElement, content: ReactNode): void {
  const root = createRoot(dom.appendChild(document.createElement('div')));
  root.render(content);
  roots.set(dom, root);
}
function unmount(dom: HTMLElement): void {
  const root = roots.get(dom);
  // CodeMirror puede retirarlo mientras React dibuja otra cosa.
  queueMicrotask(() => root?.unmount());
}

export class DiagramWidget extends BlockWidget {
  constructor(
    source: string,
    private readonly diagram: string,
  ) {
    super(source);
  }
  toDOM(view: EditorView): HTMLElement {
    const dom = this.frame(view);
    mount(dom, <ThemedDiagram source={this.diagram} />);
    return dom;
  }
  override destroy(dom: HTMLElement): void {
    super.destroy(dom);
    unmount(dom);
  }
}

export class FormulaBlockWidget extends BlockWidget {
  constructor(
    source: string,
    private readonly tex: string,
  ) {
    super(source);
  }
  toDOM(view: EditorView): HTMLElement {
    const dom = this.frame(view);
    dom.classList.add('md-math-display');
    mount(dom, <Formula tex={this.tex} display />);
    return dom;
  }
  override destroy(dom: HTMLElement): void {
    super.destroy(dom);
    unmount(dom);
  }
}

export class FormulaWidget extends WidgetType {
  constructor(private readonly tex: string) {
    super();
  }
  override eq(other: FormulaWidget): boolean {
    return other.tex === this.tex;
  }
  toDOM(): HTMLElement {
    const dom = element('span', 'md-math');
    const root = createRoot(dom);
    root.render(<Formula tex={this.tex} display={false} />);
    roots.set(dom, root);
    return dom;
  }
  override destroy(dom: HTMLElement): void {
    unmount(dom);
  }
  override ignoreEvent(): boolean {
    return false;
  }
}
