import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { getDocument } from '../documents/repository';
import { startSession } from '../documents/session';
import { closeDialog } from '../state/dialog';
import { setPreferences } from '../state/preferences';
import { clearDatabase, seed } from '../test/database';
import { customThemes } from '../themes/library';
import { TestWorker } from '../test/worker';
import type { MarkdownDocument } from '../types';

let doc: MarkdownDocument;

beforeEach(async () => {
  act(closeDialog);
  await clearDatabase();
  sessionStorage.clear();
  doc = await seed({ nombre: 'Nota', contenido: '## Hola' });
  await startSession();
});

const temaId = async () => (await getDocument(doc.id))?.temaId;
const pane = () => screen.getByRole('region', { name: 'Vista previa' });
const picker = () => screen.getByRole('combobox', { name: 'Tema del documento' });

async function expectAccessible(container: Element) {
  const { violations } = await axe(container);
  expect(violations).toEqual([]);
}

describe('temas', () => {
  it('se eligen en la cabecera o en las miniaturas, sin cambiar el tema de la aplicación', async () => {
    const { container } = render(<App />);
    await within(pane()).findByRole('heading', { name: 'Hola' });
    expect(pane().style.getPropertyValue('--surface')).toBe('#ffffff');
    await userEvent.selectOptions(picker(), 'Grotesco');
    await waitFor(() => {
      expect(pane().style.getPropertyValue('--surface')).toBe('#e9e9e6');
    });
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(await temaId()).toBe('grotesco');
    // Se escribe en el mismo papel, y de noche cambian los dos.
    const editor = () => screen.getByRole('region', { name: 'Editor' }).style;
    expect(editor().getPropertyValue('--surface')).toBe('#e9e9e6');
    act(() => {
      setPreferences({ theme: 'dark' });
    });
    expect(pane().style.getPropertyValue('--surface')).toBe('#0c0c0c');
    expect(editor().getPropertyValue('--surface')).toBe('#0c0c0c');
    act(() => {
      setPreferences({ theme: 'light' });
    });

    await userEvent.click(screen.getByText('Tema: Grotesco'));
    expect(await screen.findByRole('radio', { name: 'Grotesco' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'Imprenta' }));
    await waitFor(() => {
      expect(picker()).toHaveDisplayValue('Imprenta');
    });
    await expectAccessible(container);
  });

  it('se crean a partir de uno de serie, se cambian, se duplican y se eliminan', async () => {
    const { container } = render(<App />);
    await userEvent.click(screen.getByText('Tema: Cuaderno suizo'));
    await userEvent.click(screen.getByRole('button', { name: 'Personalizar tema' }));
    const dialog = await screen.findByRole('dialog', { name: 'Personalizar tema' });
    const name = await within(dialog).findByLabelText('Nombre');
    expect(name).toHaveValue('Cuaderno suizo (copia)');
    await userEvent.clear(name);
    await userEvent.type(name, 'Mío');
    const background = within(dialog).getByRole('textbox', { name: 'Fondo' });
    await userEvent.clear(background);
    await userEvent.type(background, 'nada');
    expect(background).toBeInvalid();
    await userEvent.clear(background);
    await userEvent.type(background, 'hsl(0, 0%, 10%)');
    const sample = within(dialog).getByRole('group', { name: 'Vista previa del tema' });
    expect(sample.style.getPropertyValue('--surface')).toBe('#1a1a1a');
    expect(within(dialog).getByText(/Contraste bajo en «Texto»/)).toBeVisible();
    await expectAccessible(container);

    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar como tema nuevo' }));
    await within(dialog).findByText('Tema «Mío» guardado.');
    const [mine] = customThemes.get() ?? [];
    expect(mine).toMatchObject({ nombre: 'Mío', colors: { background: '#1a1a1a' } });
    // Con un color cambiado, es el mismo de día y de noche.
    expect(mine).not.toHaveProperty('night');
    await waitFor(async () => {
      expect(await temaId()).toBe(mine?.id);
    });

    await userEvent.click(within(dialog).getByRole('button', { name: 'Duplicar' }));
    await within(dialog).findByText('Tema «Mío (copia)» guardado.');
    expect(customThemes.get()).toHaveLength(2);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Eliminar tema' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Eliminar tema' });
    expect(await within(confirm).findByText(/1 documento que lo usa/)).toBeVisible();
    await userEvent.click(within(confirm).getByRole('button', { name: 'Eliminar tema' }));
    await waitFor(() => {
      expect(customThemes.get()).toEqual([mine]);
    });
    expect(picker()).toHaveDisplayValue('Cuaderno suizo');
  });

  it('los cambios sin guardar siguen ahí al volver a abrir la ventana', async () => {
    render(<App />);
    await userEvent.click(screen.getByText('Tema: Cuaderno suizo'));
    const open = () => userEvent.click(screen.getByRole('button', { name: 'Personalizar tema' }));
    await open();
    await userEvent.type(await screen.findByLabelText('Nombre'), ' X');
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    await open();
    expect(await screen.findByLabelText('Nombre')).toHaveValue('Cuaderno suizo (copia) X');
    await userEvent.click(screen.getByRole('button', { name: 'Descartar cambios' }));
    expect(screen.getByLabelText('Nombre')).toHaveValue('Cuaderno suizo (copia)');
  });

  it('importar un archivo que no es un tema explica el motivo', async () => {
    render(<App />);
    await userEvent.click(screen.getByText('Tema: Cuaderno suizo'));
    await userEvent.click(screen.getByRole('button', { name: 'Personalizar tema' }));
    const input = await screen.findByLabelText('Archivo de tema');
    await userEvent.upload(input, new File(['{}'], 'x.json', { type: 'application/json' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('no es un tema');
  });
});

describe('exportar', () => {
  it('descarga el Markdown original con el nombre elegido', async () => {
    const createUrl = vi.fn<(blob: Blob) => string>(() => 'blob:prueba');
    URL.createObjectURL = createUrl;
    let fileName = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      fileName = this.download;
    });
    const { container } = render(<App />);
    await userEvent.click(screen.getByRole('button', { name: 'Exportar' }));
    const dialog = await screen.findByRole('dialog', { name: 'Exportar y compartir' });
    const name = await within(dialog).findByLabelText('Nombre del archivo');
    await userEvent.clear(name);
    await userEvent.type(name, 'a/b.md');
    await userEvent.click(within(dialog).getByRole('radio', { name: /Markdown \(\.md\)/ }));
    expect(within(dialog).getByText('Se guardará como a-b.md')).toBeVisible();
    await expectAccessible(container);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Exportar' }));
    expect(await within(dialog).findByText('a-b.md exportado.')).toBeVisible();
    expect(fileName).toBe('a-b.md');
    expect(await createUrl.mock.calls[0]?.[0].text()).toBe('## Hola');
  });

  it('se puede cancelar con el mismo botón', async () => {
    const { respond } = TestWorker;
    render(<App />);
    await within(pane()).findByRole('heading', { name: 'Hola' });
    await userEvent.click(screen.getByRole('button', { name: 'Exportar' }));
    const dialog = await screen.findByRole('dialog', { name: 'Exportar y compartir' });
    TestWorker.respond = () => null;
    try {
      await userEvent.click(await within(dialog).findByRole('button', { name: 'Exportar' }));
      const cancel = await within(dialog).findByRole('button', { name: 'Cancelar exportación' });
      expect(within(dialog).getByRole('progressbar')).toBeVisible();
      expect(cancel).toHaveFocus();
      await userEvent.click(cancel);
      expect(await within(dialog).findByText('Exportación cancelada.')).toBeVisible();
    } finally {
      TestWorker.respond = respond;
    }
  });
});
