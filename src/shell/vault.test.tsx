import { EditorView } from '@codemirror/view';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { filters, clearFilters } from '../documents/filters';
import { library } from '../documents/library';
import { getAllDocuments, getSnapshots, patchDocument } from '../documents/repository';
import { flush, session, startSession } from '../documents/session';
import { closeDialog, openDialog } from '../state/dialog';
import { getDraftText, setDraftText } from '../state/draft';
import { clearLog, logFailure } from '../state/log';
import { clearDatabase, contentOf, DAY, seed } from '../test/database';
import type { MarkdownDocument, PendingChange } from '../types';
import { write } from '../storage/database';

async function start() {
  await startSession();
  const { length } = await getAllDocuments();
  await waitFor(() => {
    expect(library.get()).toMatchObject({ status: 'ready', docs: { length } });
  });
  return render(<App />);
}

async function expectAccessible(container: Element) {
  const { violations } = await axe(container);
  expect(violations).toEqual([]);
}

const list = () => screen.getByRole('list', { name: 'Documentos' });
const choose = async (document: string, action: string) => {
  await userEvent.click(screen.getByRole('button', { name: `Acciones de ${document}` }));
  await userEvent.click(screen.getByRole('menuitem', { name: action }));
};
const stored = async (id: string) => (await getAllDocuments()).find((doc) => doc.id === id);

let doc: MarkdownDocument;

beforeEach(async () => {
  act(() => {
    closeDialog();
    clearFilters();
  });
  await clearDatabase();
  sessionStorage.clear();
  doc = await seed({ nombre: 'Nota', contenido: 'hola mundo', modificado: 2 });
});

describe('gestión de documentos', () => {
  it('crea desde una plantilla y abre el documento', async () => {
    await start();
    await userEvent.click(screen.getByRole('button', { name: 'Nuevo' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Desde una plantilla' }));
    await userEvent.type(await screen.findByRole('combobox', { name: 'Buscar una plantilla' }), 'readme');
    await userEvent.click(screen.getByRole('option', { name: /README/ }));
    expect(
      await within(list()).findByRole('button', { name: 'README', current: true }),
    ).toBeVisible();
    expect(screen.getByRole('textbox')).toHaveTextContent('# Nombre del proyecto');
    expect(document.title).toBe('README - Markdown Studio');
  });

  it('renombra, mueve, etiqueta y marca como favorito', async () => {
    const { container } = await start();
    await choose('Nota', 'Renombrar');
    const input = await screen.findByLabelText('Nombre');
    await expectAccessible(container);
    await userEvent.clear(input);
    await userEvent.type(input, 'Diario{Enter}');
    await within(list()).findByRole('button', { name: 'Diario' });

    await choose('Diario', 'Mover');
    await userEvent.type(await screen.findByLabelText('Carpeta'), 'casa/2026{Enter}');
    await screen.findByRole('option', { name: 'casa/2026 (1)' });

    await choose('Diario', 'Etiquetas');
    await userEvent.type(await screen.findByRole('textbox', { name: 'Etiquetas' }), 'uno, dos{Enter}');
    await userEvent.click(await screen.findByRole('button', { name: 'uno (1)' }));
    expect(filters.get().tags).toEqual(['uno']);
    await userEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));

    await choose('Diario', 'Añadir a favoritos');
    await screen.findByRole('option', { name: 'Favoritos (1)' });
    expect(await stored(doc.id)).toMatchObject({
      nombre: 'Diario',
      carpeta: 'casa/2026',
      etiquetas: ['uno', 'dos'],
      favorito: true,
      contenido: 'hola mundo',
    });
    await expectAccessible(container);
  });

  it('en la papelera no se edita, y borrar pide confirmación', async () => {
    const other = await seed({ nombre: 'Otra', modificado: 1 });
    const { container } = await start();
    await choose('Nota', 'Enviar a la papelera');
    expect(await screen.findByRole('alert')).toHaveTextContent('está en la papelera');
    expect(screen.queryByRole('toolbar')).toBeNull();
    const view = EditorView.findFromDOM(screen.getByRole('textbox'));
    act(() => {
      view?.dispatch({ changes: { from: 0, insert: 'x' } });
    });
    expect(getDraftText()).toBe('hola mundo');

    await userEvent.click(screen.getByRole('button', { name: 'Papelera (1)' }));
    await choose('Nota', 'Borrar');
    const dialog = await screen.findByRole('alertdialog', { name: 'Borrar' });
    const cancel = await within(dialog).findByRole('button', { name: 'Cancelar' });
    expect(cancel).toHaveFocus();
    await expectAccessible(container);
    await userEvent.click(cancel);
    expect(await stored(doc.id)).toBeDefined();

    await userEvent.click(screen.getByRole('button', { name: 'Vaciar papelera' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Vaciar papelera' });
    await userEvent.click(await within(confirm).findByRole('button', { name: 'Vaciar papelera' }));
    await waitFor(() => {
      expect(session.get().doc?.id).toBe(other.id);
    });
    expect(await stored(doc.id)).toBeUndefined();
  });

  it('solo monta las filas visibles con más de 100 documentos', async () => {
    for (let n = 0; n < 150; n++) await seed({ nombre: `Doc ${n}`, modificado: 3 + n });
    await start();
    const rows = within(list()).getAllByRole('listitem');
    expect(rows.length).toBeLessThan(40);
    expect(rows[0]).toHaveAttribute('aria-setsize', '151');
  });
});

describe('historial, búsqueda y recordatorio', () => {
  it('guarda una versión, muestra los cambios y la restaura', async () => {
    const { container } = await start();
    await choose('Nota', 'Historial');
    await userEvent.click(await screen.findByRole('button', { name: 'Guardar versión ahora' }));
    await screen.findByText('Es igual al texto actual.');
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));

    act(() => {
      setDraftText('adiós mundo');
    });
    await act(flush);
    await choose('Nota', 'Historial');
    const diff = await screen.findByRole('region', { name: 'Diferencias' });
    expect(diff).toHaveTextContent(/- hola mundo\+ adiós mundo/);
    await expectAccessible(container);
    await userEvent.click(screen.getByRole('button', { name: 'Restaurar esta versión' }));
    await screen.findByText(/Versión restaurada/);
    expect(await contentOf(doc)).toBe('hola mundo');
    expect(getDraftText()).toBe('hola mundo');
    expect((await getSnapshots(doc.id)).map(({ contenido }) => contenido)).toEqual([
      'adiós mundo',
      'hola mundo',
    ]);
  });

  it('reemplaza en varios documentos tras la vista previa y guarda una versión', async () => {
    const other = await seed({ nombre: 'Otra', contenido: 'mundo y mundo', modificado: 1 });
    const { container } = await start();
    await userEvent.keyboard('{Control>}{Shift>}f{/Shift}{/Control}');
    await userEvent.type(await screen.findByRole('searchbox'), 'mundo');
    await screen.findByText('3 coincidencias en 2 documentos.');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Reemplazar' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Reemplazar por' }), 'gente');
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Reemplazar en Nota' }));
    await expectAccessible(container);
    const button = screen.getByRole('button', { name: 'Reemplazar 2 en 1 documento' });
    await waitFor(() => {
      expect(button).toBeEnabled();
    });
    await userEvent.click(button);
    await waitFor(async () => {
      expect(await contentOf(other)).toBe('gente y gente');
    });
    expect(await contentOf(doc)).toBe('hola mundo');
    expect((await getSnapshots(other.id))[0]).toMatchObject({
      contenido: 'mundo y mundo',
      reason: 'before-replace',
    });
  });

  it('recuerda el backup y se puede posponer', async () => {
    await patchDocument(doc.id, { favorito: true });
    const old = Date.now() - 2 * DAY;
    await write(async (tx) => {
      const value: PendingChange = { since: old, last: old };
      await tx.objectStore('meta').put({ key: `pending:doc:${doc.id}`, value });
    });
    const { container } = await start();
    await screen.findByRole('button', { name: 'Respaldar ahora' });
    await expectAccessible(container);
    await userEvent.click(screen.getByRole('button', { name: 'Posponer 1 día' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Respaldar ahora' })).toBeNull();
    });
  });

  it('el diagnóstico descargado lleva métricas y fallos, pero nada del documento', async () => {
    clearLog();
    await start();
    await userEvent.type(screen.getByRole('textbox', { name: 'Editor de Markdown' }), 'palabra-secreta');
    logFailure('network', new TypeError('https://example.com/palabra-secreta'));
    act(() => {
      openDialog({ name: 'diagnostics' });
    });
    expect(await screen.findByText('Renderizado')).toBeVisible();
    expect(screen.getByText('1 fallo')).toBeVisible();

    let blob: Blob | undefined;
    URL.createObjectURL = (data) => {
      blob = data as Blob;
      return 'blob:diagnostico';
    };
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    await userEvent.click(screen.getByRole('button', { name: 'Descargar diagnóstico' }));
    const text = (await blob?.text()) ?? '';
    expect(JSON.parse(text)).toMatchObject({ type: 'markdown-studio-diagnostics', counts: {} });
    expect(text).toContain('"error": "TypeError"');
    expect(text).not.toMatch(/secreta|Bienvenida|example\.com/);
  });

  it.each([
    ['Backup de bóveda', 'backup'],
    ['Diagnóstico', 'diagnostics'],
    ['Ajustes', 'settings'],
  ] as const)('%s es accesible', async (name, page) => {
    const { container } = await start();
    act(() => {
      openDialog({ name: page });
    });
    const dialog = await screen.findByRole('dialog', { name });
    await waitFor(() => {
      expect(dialog.textContent.length).toBeGreaterThan(150);
    });
    await expectAccessible(container);
  });
});
