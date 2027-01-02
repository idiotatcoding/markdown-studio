import { completionStatus, currentCompletions, startCompletion } from '@codemirror/autocomplete';
import { EditorView } from '@codemirror/view';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { library } from '../documents/library';
import { flush, session, startSession } from '../documents/session';
import { propertiesOpen } from '../frontmatter/propertiesPanel';
import { closeDialog } from '../state/dialog';
import { getDraftText } from '../state/draft';
import { getPreferences, setPreferences } from '../state/preferences';
import { clearDatabase, seed } from '../test/database';
import { setMedia } from '../test/media';

const TEXT = '# Uno\n\n[[Otra]] y [[Nueva]]\n\n## Dos\n\ntexto';

beforeEach(async () => {
  act(() => {
    closeDialog();
    propertiesOpen.set(false);
  });
  await clearDatabase();
  sessionStorage.clear();
  await seed({ nombre: 'Otra', carpeta: 'casa', contenido: 'vuelve a [[Nota]]', modificado: 1 });
  await seed({ nombre: 'Nota', contenido: TEXT, modificado: 2 });
  await startSession();
  await waitFor(() => {
    expect(library.get().docs).toHaveLength(2);
  });
});

const press = (key: string, init: KeyboardEventInit = {}) =>
  fireEvent.keyDown(document.body, { key, code: `Key${key.toUpperCase()}`, ctrlKey: true, ...init });

function editorView(): EditorView {
  const view = EditorView.findFromDOM(screen.getByRole('textbox', { name: 'Editor de Markdown' }));
  if (!view) throw new Error('No hay editor');
  return view;
}

async function expectAccessible(container: Element) {
  const { violations } = await axe(container);
  expect(violations).toEqual([]);
}

const results = () => within(within(screen.getByRole('dialog')).getByRole('listbox'));
const options = () => results().getAllByRole('option').map((option) => option.textContent);
const openName = () => session.get().doc?.nombre;

describe('paleta y apertura rápida', () => {
  it('se maneja con el teclado y ejecuta el comando elegido', async () => {
    const { container } = render(<App />);
    expect(press('k')).toBe(false); // El navegador no hace lo suyo.
    const input = await screen.findByRole('combobox', { name: 'Buscar un comando' });
    await expectAccessible(container);
    await userEvent.type(input, 'tema aplicacion');
    expect(options()).toHaveLength(3);
    await userEvent.keyboard('{ArrowDown}');
    const chosen = results().getByRole('option', { selected: true });
    expect(chosen).toHaveTextContent('Tema de la aplicación: Oscuro');
    expect(input).toHaveAttribute('aria-activedescendant', chosen.id);
    await userEvent.keyboard('{Enter}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(getPreferences().theme).toBe('dark');
  });

  it('abre otras ventanas y avisa si nada coincide', async () => {
    render(<App />);
    press('k');
    const input = await screen.findByRole('combobox', { name: 'Buscar un comando' });
    await userEvent.type(input, 'zzz');
    expect(screen.getByText('Ningún comando coincide.')).toBeVisible();
    await userEvent.keyboard('{Enter}');
    await userEvent.clear(input);
    await userEvent.type(input, 'renombrar{Enter}');
    const dialog = await screen.findByRole('dialog', { name: 'Renombrar' });
    expect(await within(dialog).findByLabelText('Nombre')).toHaveValue('Nota');
    // Podría tener algo escrito: el atajo no la sustituye.
    expect(press('k')).toBe(false);
    expect(screen.getByRole('dialog')).toBe(dialog);
  });

  it('abre un documento por su nombre o su carpeta', async () => {
    render(<App />);
    press('p');
    const input = await screen.findByRole('combobox', { name: 'Buscar por nombre o carpeta' });
    expect(options()).toEqual(['Otracasa', 'Nota']);
    await userEvent.type(input, 'casa{Enter}');
    await waitFor(() => {
      expect(openName()).toBe('Otra');
    });
  });
});

describe('atajos', () => {
  it('cambian de vista', () => {
    render(<App />);
    const mode = () => getPreferences().viewMode;
    press('1', { code: 'Digit1' });
    expect(mode()).toBe('editor');
    press('&', { code: 'Digit2' }); // Un teclado francés.
    expect(mode()).toBe('preview');
    press('e');
    expect(mode()).toBe('editor');
    press('e');
    expect(mode()).toBe('preview');
    press('3', { code: 'Digit3' });
    expect(mode()).toBe('split');
  });

  it('dejan en paz los del navegador y el sistema', () => {
    render(<App />);
    expect(press('l')).toBe(true);
    expect(press('k', { ctrlKey: false })).toBe(true);
    expect(press('k', { ctrlKey: false, metaKey: true })).toBe(true);
    expect(press('e', { altKey: true })).toBe(true);
    expect(press('p', { shiftKey: true })).toBe(true);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('índice y enlaces', () => {
  it('el índice lleva al encabezado', async () => {
    const { container } = render(<App />);
    press('o');
    await screen.findByRole('combobox', { name: 'Buscar un encabezado' });
    await waitFor(() => {
      expect(options()).toEqual(['Uno', 'Dos']);
    });
    await expectAccessible(container);
    await userEvent.keyboard('dos{Enter}');
    await waitFor(() => {
      const { state } = editorView();
      expect(state.doc.lineAt(state.selection.main.head).text).toBe('## Dos');
    });
  });

  it('el panel muestra el índice y los enlaces entrantes, y se actualiza al escribir', async () => {
    const { container } = render(<App />);
    const toggle = screen.getByRole('button', { name: 'Índice y enlaces' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    const panel = within(screen.getByRole('complementary', { name: 'Índice y enlaces' }));
    expect(await panel.findByRole('button', { name: 'Dos' })).toBeVisible();
    await expectAccessible(container);
    act(() => {
      editorView().dispatch({ changes: { from: 0, insert: '# Cero\n\n' } });
    });
    expect(await panel.findByRole('button', { name: 'Cero' })).toBeVisible();
    await flush();
    await userEvent.click(await panel.findByRole('button', { name: 'vuelve a [[Nota]]' }));
    await waitFor(() => {
      expect(openName()).toBe('Otra');
    });
    const { from, to } = editorView().state.selection.main;
    expect(editorView().state.sliceDoc(from, to)).toBe('[[Nota]]');
  });

  it('la chuleta se queda en el panel y escribe en el cursor', async () => {
    const { container } = render(<App />);
    const toggle = await screen.findByRole('button', { name: 'Chuleta de Markdown' });
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    const panel = within(screen.getByRole('complementary', { name: 'Chuleta de Markdown' }));
    const example = (name: RegExp) => panel.findByRole('button', { name });
    await example(/Negrita/);
    await expectAccessible(container);
    const { length } = editorView().state.doc;
    act(() => {
      editorView().dispatch({ selection: { anchor: length } });
    });
    const text = () => editorView().state.doc.toString().slice(length);
    const selected = () => {
      const { from, to } = editorView().state.selection.main;
      return editorView().state.sliceDoc(from, to);
    };
    await userEvent.click(await example(/Negrita/));
    expect(text()).toBe('**texto**');
    expect(selected()).toBe('texto');
    // Con algo seleccionado, se lo aplica.
    await userEvent.click(await example(/Cursiva/));
    expect(text()).toBe('***texto***');
    act(() => {
      editorView().dispatch({ selection: { anchor: editorView().state.doc.length } });
    });
    await userEvent.click(await example(/Nota al pie/));
    expect(text()).toBe('***texto***[^1]\n\n[^1]: Texto de la nota.\n');
    expect(selected()).toBe('Texto de la nota.');
    // Dentro de un bloque de código no tendría efecto.
    await userEvent.click(await example(/Bloque de código/));
    act(() => {
      editorView().dispatch({ selection: { anchor: editorView().state.doc.toString().indexOf('print') } });
    });
    await userEvent.click(await example(/Fórmula en su línea/));
    expect(text()).toMatch(/print\(1\)\n```\n+\$\$/);
    // El índice ocupa el mismo sitio.
    await userEvent.click(screen.getByRole('button', { name: 'Índice y enlaces' }));
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('complementary', { name: 'Chuleta de Markdown' })).toBeNull();
    act(() => {
      setPreferences({ panelOpen: false });
    });
  });

  it('un enlace de la vista previa abre el documento o propone crearlo', async () => {
    const { container } = render(<App />);
    const preview = within(screen.getByRole('region', { name: 'Vista previa' }));
    const missing = await preview.findByRole('link', { name: 'Nueva' });
    expect(missing).toHaveClass('md-wikilink-missing');
    expect(missing).toHaveAccessibleDescription('Este documento no existe todavía');
    expect(preview.getByRole('link', { name: 'Otra' })).not.toHaveClass('md-wikilink-missing');
    await userEvent.click(missing);
    const dialog = within(await screen.findByRole('dialog', { name: 'Crear documento' }));
    const create = await dialog.findByRole('button', { name: 'Crear' });
    expect(create).toHaveFocus();
    await expectAccessible(container);
    await userEvent.click(create);
    await waitFor(() => {
      expect(openName()).toBe('Nueva');
    });
    expect(library.get().docs).toHaveLength(3);
  });

  it('en móvil, el índice está en el menú y no hay panel', async () => {
    setPreferences({ panelOpen: true });
    setMedia({ wide: false, dark: false });
    render(<App />);
    expect(screen.queryByRole('complementary')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Abrir menú' }));
    await userEvent.click(screen.getByRole('button', { name: 'Índice del documento' }));
    expect(await screen.findByRole('dialog', { name: 'Índice del documento' })).toBeVisible();
  });

  it('[[ propone los demás documentos y completa el enlace', async () => {
    render(<App />);
    const view = editorView();
    const end = view.state.doc.length;
    act(() => {
      view.dispatch({
        changes: { from: end, insert: '\n\n[[ot]]' },
        selection: { anchor: end + 6 },
      });
      startCompletion(view);
    });
    await waitFor(() => {
      expect(completionStatus(view.state)).toBe('active');
    });
    const [option] = currentCompletions(view.state);
    expect(option).toMatchObject({ label: 'Otra', detail: 'casa' });
    act(() => {
      if (typeof option?.apply === 'function') option.apply(view, option, end + 4, end + 6);
    });
    expect(getDraftText().slice(end)).toBe('\n\n[[Otra]]');
    expect(view.state.selection.main.head).toBe(view.state.doc.length);
  });
});

describe('propiedades', () => {
  const add = async () => {
    press('k');
    await screen.findByRole('combobox', { name: 'Buscar un comando' });
    await userEvent.keyboard('añadir propiedades{Enter}');
    return screen.findByRole('textbox', { name: 'title' });
  };

  it('se añaden, se editan en el formulario y se deshacen', async () => {
    const { container } = render(<App />);
    expect(screen.queryByText('Propiedades')).toBeNull();
    const title = await add();
    expect(getDraftText()).toBe(`---\ntitle: "Nota"\n---\n\n${TEXT}`);
    await expectAccessible(container);
    await userEvent.clear(title);
    await userEvent.type(title, 'Diario{Enter}');
    expect(getDraftText()).toContain('title: "Diario"\n');

    await userEvent.type(screen.getByRole('textbox', { name: 'Nombre' }), 'tags');
    await userEvent.type(screen.getByRole('textbox', { name: 'Valor' }), '[[a, b]{Enter}');
    const tags = await screen.findByRole('textbox', { name: 'tags' });
    expect(tags).toHaveValue('a, b');
    await userEvent.type(tags, ', c');
    await userEvent.tab();
    expect(getDraftText()).toContain('\ntags: [a, b, c]\n---');

    await userEvent.click(screen.getByRole('button', { name: 'Quitar tags' }));
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(await screen.findByRole('textbox', { name: 'tags' })).toHaveValue('a, b, c');
  });

  it('en crudo no se aplica un YAML que no es válido', async () => {
    const { container } = render(<App />);
    await add();
    await userEvent.click(screen.getByRole('button', { name: 'Editar en crudo' }));
    const raw = screen.getByRole('textbox', { name: 'Propiedades en YAML' });
    const type = (value: string) => fireEvent.change(raw, { target: { value } });
    type('title: [1');
    expect(screen.getByText('El YAML no es válido. Revisa la línea 1.')).toBeVisible();
    await expectAccessible(container);
    const apply = screen.getByRole('button', { name: 'Aplicar' });
    await userEvent.click(apply);
    expect(getDraftText()).toContain('title: "Nota"');
    type('\ntitle: x');
    await userEvent.click(apply);
    expect(screen.getByText(/Escribe una propiedad por línea/)).toBeVisible();
    type('a: 1\nb: {c: 2}\n');
    await userEvent.click(apply);
    expect(getDraftText()).toBe(`---\na: 1\nb: {c: 2}\n---\n\n${TEXT}`);
    type('');
    await userEvent.click(apply);
    expect(getDraftText()).toBe(TEXT);
    await waitFor(() => {
      expect(screen.queryByText('Propiedades')).toBeNull();
    });
  });
});
