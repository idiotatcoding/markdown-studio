import { forceParsing } from '@codemirror/language';
import { EditorSelection, EditorState } from '@codemirror/state';
import { EditorView, runScopeHandlers } from '@codemirror/view';
import { axe } from 'jest-axe';
import { afterEach, describe, expect, it } from 'vitest';
import { gfm } from './markdownLanguage';
import { cellRanges } from './tableModel';
import { editTable, tableEditing } from './tables';

let view: EditorView;

/** `^` marca el cursor. */
function open(marked: string, readOnly = false): void {
  const at = marked.indexOf('^');
  const doc = marked.replace('^', '');
  view = new EditorView({
    parent: document.body,
    state: EditorState.create({
      doc,
      selection: EditorSelection.cursor(at),
      extensions: [gfm(), tableEditing, EditorState.readOnly.of(readOnly)],
    }),
  });
  forceParsing(view, doc.length, 5000);
}

const press = (key: string, shiftKey = false) =>
  runScopeHandlers(view, new KeyboardEvent('keydown', { key, shiftKey }), 'editor');
const text = () => view.state.doc.toString();
const selected = () => view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to);

describe('filas', () => {
  it('distingue las celdas, también con barras escapadas o sin barras a los lados', () => {
    const cells = (row: string) => cellRanges(row).map(({ from, to }) => row.slice(from, to));
    expect(cells('| a | b \\| c |')).toEqual(['a', 'b \\| c']);
    expect(cells('a | b')).toEqual(['a', 'b']);
    expect(cells('|  | x |  ')).toEqual(['', 'x']);
    expect(cells('| a |')).toEqual(['a']);
  });
});

describe('edición de tablas', () => {
  afterEach(() => {
    view.destroy();
  });

  it('Tab recorre las celdas, alinea las columnas y añade una fila al final', () => {
    open('| N^ | Valor |\n|:-|-:|\n| uno | 2 |');
    expect(press('Tab')).toBe(true);
    expect(text()).toBe('| N   | Valor |\n| :-- | ----: |\n| uno | 2     |');
    expect(selected()).toBe('Valor');
    press('Tab');
    expect(selected()).toBe('uno');
    press('Tab');
    press('Tab');
    expect(text().split('\n')).toHaveLength(4);
    expect(text().endsWith('\n|     |       |')).toBe(true);
    press('Tab', true);
    expect(selected()).toBe('2');
  });

  it('Entrar baja a la celda siguiente y, en una fila vacía, sale de la tabla', () => {
    open('| a^ | b |\n| - | - |\n| c | d |');
    press('Enter');
    expect(selected()).toBe('c');
    press('Enter');
    expect(text()).toMatch(/\n\| {5}\| {5}\|$/);
    press('Enter');
    expect(text()).toBe('| a   | b   |\n| --- | --- |\n| c   | d   |\n\n');
    expect(view.state.selection.main.head).toBe(text().length);
  });

  it('detrás de la última barra, Entrar sigue siendo un salto de línea', () => {
    open('| a | b |\n| - | - |^');
    expect(press('Enter')).toBe(false);
  });

  it('añade, quita y alinea filas y columnas', () => {
    open('| a | b |\n| - | - |\n| c^ | d |');
    editTable(view, 'addAfter');
    expect(text()).toBe('| a   |     | b   |\n| --- | --- | --- |\n| c   |     | d   |');
    editTable(view, 'center');
    expect(text().split('\n')[1]).toBe('| --- | :-: | --- |');
    editTable(view, 'center');
    expect(text().split('\n')[1]).toBe('| --- | --- | --- |');
    editTable(view, 'removeColumn');
    editTable(view, 'addRow');
    expect(text().split('\n')).toHaveLength(4);
    editTable(view, 'removeRow');
    editTable(view, 'removeRow');
    expect(text()).toBe('| a   | b   |\n| --- | --- |');
    expect(editTable(view, 'removeRow')).toBe(false);
  });

  it('respeta las marcas de una cita y lo que hay alrededor', () => {
    open('Antes\n\n> | a^ | b |\n> |---|---|\n> | c | d |\n\nDespués');
    editTable(view, 'addRow');
    expect(text()).toBe(
      'Antes\n\n> | a   | b   |\n> | --- | --- |\n> |     |     |\n> | c   | d   |\n\nDespués',
    );
  });

  it('muestra los botones solo dentro de una tabla que se puede cambiar', async () => {
    open('texto^\n\n| a | b |\n| - | - |');
    const tools = () => view.dom.querySelector('.table-tools');
    expect(tools()).toBeNull();
    expect(press('Tab')).toBe(false);
    view.dispatch({ selection: { anchor: 9 } });
    expect(tools()).toHaveAttribute('aria-label', 'Tabla');
    expect((await axe(tools() as Element)).violations).toEqual([]);
    view.destroy();
    open('| a^ | b |\n| - | - |', true);
    expect(tools()).toBeNull();
    expect(press('Tab')).toBe(false);
  });
});
