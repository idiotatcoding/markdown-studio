import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { loadLibrary } from '../documents/library';
import * as repository from '../documents/repository';
import { startSession } from '../documents/session';
import AppDialog from '../shell/dialogs';
import { dialog, openDialog } from '../state/dialog';
import { loadThemes } from '../themes/library';
import { clearDatabase, DAY, seed } from '../test/database';
import type { DocumentId } from '../types';
import { cardKeys, loadProgress, saveProgress } from './progress';

function Host() {
  const request = dialog.use();
  return request && <AppDialog request={request} />;
}

async function open() {
  await startSession();
  await loadLibrary();
  await loadThemes();
  openDialog({ name: 'today' });
  render(<Host />);
}

/** Ya repasada: vuelve a tocar dentro de `days` días. */
async function started(id: DocumentId, question: string, days: number) {
  const [key = ''] = await cardKeys([question]);
  await saveProgress(id, key, { step: 1, due: Date.now() + days * DAY, last: 1 });
}

const button = (name: string | RegExp) => screen.findByRole('button', { name });

beforeEach(clearDatabase);

it('reúne las que tocan de todos los documentos y al acabar vuelve a la lista', async () => {
  const text = '¿Igual? :: ';
  const geo = await seed({ nombre: 'Geografía', contenido: `${text}París\n¿Nueva? :: Sí` });
  const art = await seed({ nombre: 'Arte', carpeta: 'Curso', contenido: `${text}Goya` });
  const trash = await seed({ nombre: 'Vieja', contenido: `${text}No`, enPapelera: true });
  await seed({ nombre: 'Sin tarjetas', contenido: 'texto' });
  await started(geo.id, '¿Igual?', -2);
  await started(art.id, '¿Igual?', -5);
  await started(trash.id, '¿Igual?', -9);
  await open();
  expect(await screen.findByText('Tocan 2 tarjetas de 2 documentos.')).toBeVisible();
  expect(await button(/Arte Curso 1 para hoy/)).toBeVisible();
  const fresh = screen.getByRole('region', { name: 'Sin empezar' });
  expect(within(fresh).getAllByRole('button')).toHaveLength(1);

  await userEvent.click(await button('Repasar las 2'));
  // La que más lleva esperando, y de qué documento es.
  expect(await screen.findByText('Quedan 2')).toBeVisible();
  expect(screen.getByText('Arte')).toBeVisible();
  await userEvent.keyboard(' ');
  expect(screen.getByText('Goya')).toBeVisible();
  await userEvent.keyboard('2');
  expect(screen.getByText('Geografía')).toBeVisible();
  await userEvent.keyboard(' 2');
  expect(screen.getByRole('heading', { name: 'Repaso terminado' })).toBeVisible();
  // La misma pregunta en dos documentos no comparte progreso.
  for (const { id } of [geo, art]) {
    await vi.waitFor(async () => {
      expect(Object.values(await loadProgress(id))).toMatchObject([{ step: 2 }]);
    });
  }
  await userEvent.click(await button('Cerrar'));
  expect(await screen.findByText(/Hoy no toca ninguna\. Las próximas tocan en 3 días\./)).toBeVisible();
  await userEvent.click(await button(/Geografía 1 nueva/));
  expect(await screen.findByText('¿Nueva?')).toBeVisible();
  expect(screen.getByText('Queda 1')).toBeVisible();
});

it('sin tarjetas explica cómo escribirlas', async () => {
  await seed({ contenido: 'texto' });
  await open();
  expect(await screen.findByText('¿Capital de Francia? :: París')).toBeVisible();
});

it('si no se pueden leer, lo dice', async () => {
  await seed({ contenido: '¿a? :: b' });
  const read = vi.spyOn(repository, 'getDocument');
  await startSession();
  read.mockRejectedValue(new Error('fallo'));
  await loadLibrary();
  await loadThemes();
  openDialog({ name: 'today' });
  render(<Host />);
  expect(await screen.findByRole('alert')).toHaveTextContent('No se han podido leer tus tarjetas');
  read.mockRestore();
});
