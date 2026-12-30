import { EditorView } from '@codemirror/view';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { getDraftText } from './state/draft';
import { getPreferences } from './state/preferences';
import { setMedia } from './test/media';

function editorView(): EditorView {
  const view = EditorView.findFromDOM(screen.getByRole('textbox', { name: 'Editor de Markdown' }));
  if (!view) throw new Error('No hay editor');
  return view;
}

function type(text: string) {
  act(() => {
    editorView().dispatch({ changes: { from: 0, insert: text } });
  });
}

async function expectAccessible(container: Element) {
  // El contraste necesita un navegador real: lo cubre Playwright.
  const { violations } = await axe(container);
  expect(violations).toEqual([]);
}

describe('App', () => {
  it('lleva el texto del editor a la vista previa y a las estadísticas', async () => {
    const { container } = render(<App />);
    type('Hola mundo');
    expect(getDraftText()).toBe('Hola mundo');
    const preview = screen.getByRole('region', { name: 'Vista previa' });
    expect(await within(preview).findByText('Hola mundo')).toBeVisible();
    expect(await screen.findByText('2 palabras')).toBeVisible();
    expect(screen.getByText(/Sin guardar/)).toBeVisible();
    await expectAccessible(container);
  });

  it('muestra el HTML escrito como texto', () => {
    render(<App />);
    type('<img src=x onerror="alert(1)">');
    expect(document.querySelector('.pane-preview img')).toBeNull();
  });

  it('cambia de vista sin desmontar el editor', async () => {
    render(<App />);
    const view = editorView();
    await userEvent.click(screen.getByRole('radio', { name: 'Vista previa' }));
    expect(screen.queryByRole('textbox')).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: 'Editor' }));
    expect(editorView()).toBe(view);
    expect(screen.queryByRole('region', { name: 'Vista previa' })).toBeNull();
  });

  it('en una columna sustituye Dividido por Editor y conserva la preferencia', () => {
    setMedia({ wide: false, dark: false });
    render(<App />);
    expect(screen.queryByRole('radio', { name: 'Dividido' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Editor' })).toBeChecked();
    setMedia({ wide: true, dark: false });
    expect(screen.getByRole('radio', { name: 'Dividido' })).toBeChecked();
  });

  it('sigue el tema del sistema hasta que se elige otro', async () => {
    render(<App />);
    const { dataset } = document.documentElement;
    expect(dataset.theme).toBe('light');
    setMedia({ wide: true, dark: true });
    expect(dataset.theme).toBe('dark');
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Tema de la aplicación' }),
      'light',
    );
    expect(dataset.theme).toBe('light');
  });

  it('cambia de idioma desde Ajustes sin perder el texto', async () => {
    const { container } = render(<App />);
    type('texto');
    const [settings] = screen.getAllByRole('button', { name: 'Ajustes' });
    if (!settings) throw new Error('No hay botón de ajustes');
    await userEvent.click(settings);
    const dialog = await screen.findByRole('dialog', { name: 'Ajustes' });
    await expectAccessible(container);
    await userEvent.selectOptions(await within(dialog).findByLabelText('Idioma'), 'en');
    expect(document.documentElement.lang).toBe('en');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    const editor = screen.getByRole('textbox', { name: 'Markdown editor' });
    expect(editor).toHaveTextContent('texto');
  });

  it('abre cada ventana desde el menú móvil', async () => {
    setMedia({ wide: false, dark: false });
    render(<App />);
    for (const name of ['Ajustes', 'Diagnóstico', 'Accesibilidad', 'Acerca de']) {
      await userEvent.click(screen.getByRole('button', { name: 'Abrir menú' }));
      await userEvent.click(screen.getByRole('button', { name: 'Ajustes y sincronización' }));
      // Los demás se abren desde los ajustes.
      if (name !== 'Ajustes') await userEvent.click(screen.getByRole('button', { name }));
      expect(screen.getAllByRole('dialog')).toHaveLength(1);
      const dialog = await screen.findByRole('dialog', { name });
      await userEvent.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    }
  });

  it('el corrector se activa y se desactiva en los ajustes, sin crear el editor de nuevo', async () => {
    render(<App />);
    const view = editorView();
    expect(view.contentDOM).toHaveAttribute('spellcheck', 'true');
    expect(view.contentDOM).toHaveAttribute('autocapitalize', 'sentences');
    const [settings] = screen.getAllByRole('button', { name: 'Ajustes' });
    if (settings) await userEvent.click(settings);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Corregir la ortografía al escribir' }));
    expect(getPreferences().spellcheck).toBe(false);
    expect(editorView()).toBe(view);
    expect(view.contentDOM).toHaveAttribute('spellcheck', 'false');
    expect(view.contentDOM).toHaveAttribute('autocapitalize', 'off');
  });

  it('en un iPhone no activa las comillas ni los guiones tipográficos', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone)');
    render(<App />);
    expect(editorView().contentDOM).toHaveAttribute('spellcheck', 'false');
    expect(editorView().contentDOM).toHaveAttribute('autocorrect', 'on');
  });

  it('oculta y muestra la barra lateral', async () => {
    render(<App />);
    await userEvent.click(screen.getByRole('button', { name: 'Ocultar barra lateral' }));
    expect(screen.queryByRole('complementary')).toBeNull();
    expect(getPreferences().sidebarOpen).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar barra lateral' }));
    expect(screen.getByRole('complementary')).toBeVisible();
  });

  it('carga la gramática HTML cuando el documento la necesita y conserva el texto', async () => {
    render(<App />);
    type('<div class="a">hola</div>');
    await waitFor(() => {
      expect(editorView().state.languageDataAt('autocomplete', 0).length).toBeGreaterThan(0);
    });
    expect(editorView().state.doc.toString()).toBe('<div class="a">hola</div>');
  });
});
