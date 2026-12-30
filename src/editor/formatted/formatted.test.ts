import { forceParsing } from '@codemirror/language';
import { Compartment, EditorState } from '@codemirror/state';
import { EditorView, runScopeHandlers } from '@codemirror/view';
import { screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { gfm } from '../markdownLanguage';
import { formatted } from './formatted';
import { setFocused } from './reveal';

let view: EditorView;

function open(doc: string, readOnly = false): void {
  act(() => {
    view = new EditorView({
      parent: document.body,
      state: EditorState.create({
        doc,
        extensions: [gfm(), formatted, EditorState.readOnly.of(readOnly)],
      }),
    });
    forceParsing(view, doc.length, 5000);
  });
}

/** Lleva el cursor justo delante de un texto, con el foco en el editor. */
function goTo(text: string): void {
  act(() => {
    const anchor = view.state.doc.toString().indexOf(text);
    view.dispatch({ selection: { anchor }, effects: setFocused.of(true) });
  });
}

const lines = () => [...view.dom.querySelectorAll('.cm-line')].map(({ textContent }) => textContent);
const find = (selector: string) => view.dom.querySelector(selector);

afterEach(() => {
  act(() => {
    view.destroy();
  });
});

describe('edición con el formato a la vista', () => {
  it('oculta las marcas y las enseña solo donde está el cursor', () => {
    open('# Uno ##\n\n**dos** y *tres* con `cuatro` y ~~cinco~~\n\n[seis](https://a.b) <http://c.d> \\*');
    const plain = ['Uno', '', 'dos y tres con cuatro y cinco', '', 'seis http://c.d *'];
    expect(lines()).toEqual(plain);
    expect(find('.cm-f-h1')?.textContent).toBe('Uno');
    goTo('os**');
    expect(lines()[2]).toBe('**dos** y tres con cuatro y cinco');
    goTo('Uno');
    expect(lines()).toEqual(['# Uno ##', ...plain.slice(1)]);
    goTo('eis]');
    expect(lines()[4]).toBe('[seis](https://a.b) http://c.d *');
    // Sin el foco, se lee el documento terminado.
    act(() => {
      view.dispatch({ effects: setFocused.of(false) });
    });
    expect(lines()).toEqual(plain);
  });

  it('se activa y se desactiva con el documento abierto', () => {
    const mode = new Compartment();
    view = new EditorView({
      parent: document.body,
      state: EditorState.create({ doc: '**a**\n\n$$\nx\n$$', extensions: [gfm(), mode.of([])] }),
    });
    act(() => {
      view.dispatch({ effects: mode.reconfigure(formatted) });
    });
    expect(lines()[0]).toBe('a');
    act(() => {
      view.dispatch({ effects: mode.reconfigure([]) });
    });
    expect(lines()[0]).toBe('**a**');
  });

  it('no cambia nunca el texto del documento', () => {
    const doc = '---\ntitle: a\n---\n\n# T\n\n- [ ] x\n\n|a|b|\n|-|-|\n|c|d|\n\n$$\nx\n$$\n';
    open(doc);
    goTo('# T');
    goTo('c|d');
    expect(view.state.doc.toString()).toBe(doc);
  });

  it('muestra listas, tareas que se pueden marcar, citas y avisos', () => {
    open('- a\n- [ ] tarea\n\n> cita\n\n> [!TIP]\n> aviso\n\n---\n');
    expect(lines()).toEqual(['\u2022a', 'tarea', '', 'cita', '', 'Consejo', 'aviso', '', '', '']);
    expect(find('.cm-f-tip')).not.toBeNull();
    expect(find('.cm-f-rule')).not.toBeNull();
    const task = screen.getByRole<HTMLInputElement>('checkbox', { name: 'tarea' });
    act(() => {
      task.click();
    });
    expect(view.state.doc.line(2).text).toBe('- [x] tarea');
    expect(screen.getByRole('checkbox', { name: 'tarea' })).toBeChecked();
  });

  it('dibuja las tablas con su formato, sin interpretar HTML, y se entra en ellas con las flechas', () => {
    open('antes\n\n| a | **b** |\n| - | -: |\n| <img src=x> | c \\| `d` |\n\nfin');
    const cells = [...view.dom.querySelectorAll('th, td')];
    expect(cells.map(({ textContent }) => textContent)).toEqual(['a', 'b', '<img src=x>', 'c | d']);
    expect(find('th strong, td code')).not.toBeNull();
    expect(find('.cm-f-table img')).toBeNull();
    expect((cells[3] as HTMLElement).style.textAlign).toBe('right');
    act(() => {
      cells[2]?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    });
    expect(view.state.sliceDoc(view.state.selection.main.head).startsWith('<img')).toBe(true);
  });

  it('las flechas no se saltan un bloque dibujado', () => {
    open('uno\n\n$$\nx\n$$\n\nfin');
    expect(find('.cm-f-block')).not.toBeNull();
    act(() => {
      view.dispatch({ selection: { anchor: 4 }, effects: setFocused.of(true) });
    });
    view.moveVertically = (range) => range; // jsdom no calcula el diseño.
    act(() => {
      runScopeHandlers(view, new KeyboardEvent('keydown', { key: 'ArrowDown' }), 'editor');
    });
    expect(view.state.selection.main.head).toBe(5);
    expect(find('.cm-f-block')).toBeNull();
  });

  it('deja como están el código, las propiedades y los importes', () => {
    open('---\ntitle: *a*\n---\n\n`**x** $a$ [[y]]`\n\n```\n**x**\n[[y]]\n```\n\ncuesta $5 o $10');
    expect(lines().join('\n')).toBe(
      '---\ntitle: *a*\n---\n\n**x** $a$ [[y]]\n\n\n**x**\n[[y]]\n\n\ncuesta $5 o $10',
    );
    expect(find('.md-math')).toBeNull();
  });

  it('muestra los enlaces a documentos por su nombre o su alias', () => {
    open('[[Uno]] y [[Dos|otro]] y [[Tres|]]');
    expect(lines()).toEqual(['Uno y otro y Tres']);
    goTo('Dos');
    expect(lines()).toEqual(['Uno y [[Dos|otro]] y Tres']);
  });

  it('en solo lectura no enseña las marcas ni deja marcar tareas', () => {
    open('**a**\n\n- [ ] b', true);
    goTo('a**');
    expect(lines()[0]).toBe('a');
    expect(screen.getByRole('checkbox')).toBeDisabled();
  });

  it('avisa de una imagen que no se puede mostrar', async () => {
    open('![foto](no-existe.png)');
    expect(await screen.findByText(/no disponible: foto/i)).toBeVisible();
  });
});
