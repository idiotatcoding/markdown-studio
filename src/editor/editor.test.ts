import { undo } from '@codemirror/commands';
import { CompletionContext } from '@codemirror/autocomplete';
import { forceParsing, indentUnit } from '@codemirror/language';
import { EditorSelection, EditorState, type Extension, type TransactionSpec } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { fireEvent, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useNotice } from '../state/notice';
import { assetUrl, MAX_ASSET_BYTES } from '../storage/assets';
import * as commands from './commands';
import { htmlToMarkdown } from './htmlToMarkdown';
import { gfm } from './markdownLanguage';
import { focusMode, typewriterMode } from './modes';
import { pendingRanges, replaceSelectionLater } from './pendingRanges';
import { editorSetup } from './setup';
import { slashCommands } from './slashCommands';
import { smartPaste } from './smartPaste';

let view: EditorView;

/** `|` marca el cursor; dos `|`, los extremos de la selección. */
function open(marked: string, ...extensions: Extension[]): EditorView {
  const [before = '', middle, after] = marked.split('|');
  const doc = before + (middle ?? '') + (after ?? '');
  const head = after === undefined ? before.length : before.length + (middle ?? '').length;
  view = new EditorView({
    parent: document.body,
    state: EditorState.create({
      doc,
      selection: EditorSelection.single(before.length, head),
      extensions: [editorSetup, gfm(), indentUnit.of('    '), pendingRanges, ...extensions],
    }),
  });
  forceParsing(view, doc.length, 5000);
  return view;
}

function marked(): string {
  const { from, to } = view.state.selection.main;
  const text = view.state.doc.toString();
  const middle = from === to ? '' : `${text.slice(from, to)}|`;
  return `${text.slice(0, from)}|${middle}${text.slice(to)}`;
}

afterEach(() => {
  view.destroy();
});

describe('comandos de formato', () => {
  it.each<[string, (view: EditorView) => void, string]>([
    ['a |b| c', (v) => { commands.toggleInline(v, '**'); }, 'a **|b|** c'],
    ['a **|b|** c', (v) => { commands.toggleInline(v, '**'); }, 'a |b| c'],
    ['**|b|**', (v) => { commands.toggleInline(v, '*'); }, '***|b|***'],
    ['***|b|***', (v) => { commands.toggleInline(v, '**'); }, '*|b|*'],
    ['a| b |c', (v) => { commands.toggleInline(v, '~~'); }, 'a ~~|b|~~ c'],
    ['|', (v) => { commands.toggleInline(v, '**'); }, '**|**'],
    ['ho|la', (v) => { commands.toggleHeading(v, 2); }, '## ho|la'],
    ['# ho|la', (v) => { commands.toggleHeading(v, 2); }, '## ho|la'],
    ['## ho|la', (v) => { commands.toggleHeading(v, 2); }, 'ho|la'],
    ['|', (v) => { commands.toggleList(v, 'task'); }, '- [ ] |'],
    ['- a|', (v) => { commands.toggleList(v, 'task'); }, '- [ ] a|'],
    ['- [x] a|', (v) => { commands.toggleList(v, 'task'); }, 'a|'],
    ['a|', (v) => { commands.toggleQuote(v); }, '> a|'],
    ['> a|', (v) => { commands.toggleQuote(v); }, 'a|'],
    ['|', (v) => { commands.insertLink(v); }, '[|](https://)'],
    ['|a|', (v) => { commands.insertLink(v, true); }, '![a](|https://|)'],
    ['|https://a.com|', (v) => { commands.insertLink(v); }, '[|](https://a.com)'],
    ['|a|', (v) => { commands.toggleCode(v); }, '`|a|`'],
    ['ho|la', (v) => { commands.appendBlock(v, '---'); }, 'hola\n\n---|\n'],
    ['a\n|\nb', (v) => { commands.appendBlock(v, '---'); }, 'a\n\n---|\n\nb'],
  ])('%s', (before, run, after) => {
    open(before);
    run(view);
    expect(marked()).toBe(after);
  });

  it('numera varias líneas y respeta las que están en blanco', () => {
    open('|a\n\nb|');
    commands.toggleList(view, 'ordered');
    expect(view.state.doc.toString()).toBe('1. a\n\n2. b');
    commands.toggleList(view, 'ordered');
    expect(view.state.doc.toString()).toBe('a\n\nb');
  });

  it('usa una valla más larga que las del código seleccionado', () => {
    open('|```\na\n```|');
    commands.toggleCode(view);
    expect(view.state.doc.toString()).toBe('````\n```\na\n```\n````\n');
  });

  it('Tab anida listas y, fuera de ellas, inserta espacios en el cursor', () => {
    const tab = commands.formatKeymap.find(({ key }) => key === 'Tab');
    open('1. a\n2. b|');
    tab?.run?.(view);
    expect(marked()).toBe('1. a\n    2. b|');
    tab?.shift?.(view);
    expect(marked()).toBe('1. a\n2. b|');
    view.destroy();
    open('a|b');
    tab?.run?.(view);
    expect(marked()).toBe('a    |b');
  });
});

describe('teclado', () => {
  const press = (key: string, code: number, modifiers = {}) =>
    fireEvent.keyDown(view.contentDOM, { key, keyCode: code, ...modifiers });

  it('Ctrl+Z y Ctrl+Mayús+Z deshacen y rehacen en cualquier sistema', () => {
    open('a|');
    view.dispatch({ changes: { from: 1, insert: 'b' }, userEvent: 'input.type' });
    press('z', 90, { ctrlKey: true });
    expect(view.state.doc.toString()).toBe('a');
    press('Z', 90, { ctrlKey: true, shiftKey: true });
    expect(view.state.doc.toString()).toBe('ab');
  });

  it.each([
    ['- [x] a|', '- [x] a\n- [ ] |'],
    ['1. a|', '1. a\n2. |'],
  ])('Intro continúa la lista: %s', (before, after) => {
    open(before);
    press('Enter', 13);
    expect(marked()).toBe(after);
  });
});

describe('comandos con /', () => {
  const complete = async () => {
    const position = view.state.selection.main.head;
    const context = new CompletionContext(view.state, position, false);
    const sources = view.state.languageDataAt<(c: CompletionContext) => unknown>('autocomplete', position);
    const results = await Promise.all(sources.map((source) => source(context)));
    return results.find(Boolean) as
      | { from: number; options: { label: string; apply: (...args: unknown[]) => void }[] }
      | undefined;
  };

  it('insertan el bloque en lugar de lo escrito', async () => {
    open('hola\n/ta|', slashCommands('es'));
    const result = await complete();
    const table = result?.options.find(({ label }) => label === '/tabla');
    table?.apply(view, table, result?.from, view.state.selection.main.head);
    expect(view.state.doc.toString()).toMatch(/^hola\n\n\| Columna 1 \| Columna 2 \|\n\| -+ \| -+ \|/);
  });

  it('las plantillas llegan bajo demanda', async () => {
    open('/|', slashCommands('es'));
    const result = await complete();
    const readme = result?.options.find(({ label }) => label === '/plantilla-readme');
    readme?.apply(view, readme, 0, 1);
    await vi.waitFor(() => {
      expect(view.state.doc.toString()).toMatch(/^# Nombre del proyecto/);
    });
  });

  it('no aparecen en mitad de una frase ni dentro de código', async () => {
    open('y/o|', slashCommands('es'));
    expect(await complete()).toBeUndefined();
    view.destroy();
    open('```\n/ta|\n```', slashCommands('es'));
    expect(await complete()).toBeUndefined();
  });
});

describe('modos', () => {
  it('Focus atenúa los bloques sin cursor', () => {
    open('uno\nuno\n\ndos|\ndos\n\ntres', focusMode);
    const dimmed = () =>
      [...view.contentDOM.querySelectorAll('.cm-dimmed')].map((line) => line.textContent);
    expect(dimmed()).toEqual(['uno', 'uno', '', '', 'tres']);
    view.dispatch({ selection: { anchor: 0 } });
    expect(dimmed()).toEqual(['', 'dos', 'dos', '', 'tres']);
  });

  it('Typewriter centra la línea al escribir, pero no al seleccionar con el puntero', () => {
    open('uno|', typewriterMode);
    const scrolls = (spec: TransactionSpec) =>
      view.state.update(spec).effects.length;
    expect(scrolls({ selection: { anchor: 0 } })).toBe(1);
    expect(scrolls({ changes: { from: 0, insert: 'a' } })).toBe(1);
    expect(scrolls({ selection: { anchor: 0 }, userEvent: 'select.pointer' })).toBe(0);
  });
});

describe('pegado inteligente', () => {
  beforeEach(() => {
    URL.createObjectURL = () => 'blob:prueba';
  });

  function paste(data: Record<string, string>, files: File[] = []): boolean {
    const event = new Event('paste', { bubbles: true, cancelable: true });
    const clipboardData = {
      getData: (type: string) => data[type] ?? '',
      types: Object.keys(data),
      files,
      items: [],
    };
    Object.assign(event, { clipboardData });
    return !view.contentDOM.dispatchEvent(event);
  }
  const text = () => view.state.doc.toString();

  it('una URL sobre una selección crea un enlace', () => {
    open('ver |esto| aquí', smartPaste('es'));
    paste({ 'text/plain': 'https://a.com/b_(c)' });
    expect(text()).toBe('ver [esto](https://a.com/b_%28c%29) aquí');
    undo(view);
    expect(text()).toBe('ver esto aquí');
  });

  it('dentro de código no transforma nada', () => {
    open('```\n|a|\n```', smartPaste('es'));
    paste({ 'text/plain': 'https://a.com' });
    expect(text()).toBe('```\nhttps://a.com\n```');
  });

  it('el HTML con formato pasa a Markdown; el que no aporta nada, a texto', async () => {
    open('|', smartPaste('es'));
    paste({ 'text/plain': 'hola', 'text/html': '<p>ho<b>la</b><script>alert(1)</script></p>' });
    await vi.waitFor(() => {
      expect(text()).toBe('ho**la**');
    });
    view.destroy();
    open('|', smartPaste('es'));
    paste({ 'text/plain': 'a < b', 'text/html': '<span style="color:red">a &lt; b</span>' });
    expect(text()).toBe('a < b');
  });

  it('una imagen se guarda en el dispositivo y se referencia', async () => {
    open('|', smartPaste('es'));
    paste({}, [new File(['png'], 'foto.png', { type: 'image/png' })]);
    await vi.waitFor(() => {
      expect(text()).toMatch(/^!\[foto\]\(asset:[\w-]+\)$/);
    });
    const id = /asset:([\w-]+)/.exec(text())?.[1] ?? '';
    expect(await assetUrl(id)).toBe('blob:prueba');
    expect(await assetUrl('no-existe')).toBeNull();
  });

  it('rechaza SVG e imágenes por encima del límite, con un aviso', async () => {
    open('a|', smartPaste('es'));
    const { result } = renderHook(useNotice);
    paste({}, [new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' })]);
    await waitFor(() => {
      expect(result.current).toMatch(/no admitido/);
    });
    paste({}, [
      new File([new Uint8Array(MAX_ASSET_BYTES + 1)], 'a.png', { type: 'image/png' }),
    ]);
    await waitFor(() => {
      expect(result.current).toMatch(/límite de 5 MB/);
    });
    expect(text()).toBe('a');
  });

  it('lo escrito mientras llega el resultado se conserva', async () => {
    open('a |b| c');
    let resolve: (text: string) => void = () => undefined;
    const done = replaceSelectionLater(view, new Promise((r) => (resolve = r)));
    view.dispatch({ changes: { from: 0, insert: '>> ' }, selection: { anchor: 0 } });
    resolve('X');
    await done;
    expect(marked()).toBe('|>> a X c');
  });
});

describe('HTML a Markdown', () => {
  beforeEach(() => {
    open('');
  });

  it.each([
    ['<h2>Hola</h2><p>a <em>b</em> <del>c</del></p>', '## Hola\n\na *b* ~~c~~'],
    ['<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul>', '- a\n  - b\n- c'],
    ['<ol start="3"><li>a</li><li>b</li></ol>', '3. a\n4. b'],
    ['<ul><li><input type="checkbox" checked> a</li><li><input type="checkbox"> b</li></ul>', '- [x] a\n- [ ] b'],
    ['<table><tr><th>a</th><th>b|c</th></tr><tr><td>1</td><td>2</td></tr></table>', '| a | b\\|c |\n| --- | --- |\n| 1 | 2 |'],
    ['<pre><code class="language-js">a = 1;\n</code></pre>', '```js\na = 1;\n```'],
    ['<a href="javascript:alert(1)">x</a> <a href="https://a.com">y</a>', 'x [y](https://a.com)'],
    ['<b style="font-weight:normal"><p><span style="font-weight:700">a</span> b</p></b>', '**a** b'],
    ['<img src="x" onerror="alert(1)">z', 'z'],
  ])('%s', (html, markdown) => {
    expect(htmlToMarkdown(html)).toBe(markdown);
  });
});
