import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { importBackup } from '../backup/import';
import { createBackup } from '../backup/vault';
import { parseBackup } from '../backup/format';
import { cardsKey, getAllDocuments, purgeDocuments } from '../documents/repository';
import { startSession } from '../documents/session';
import { loadThemes } from '../themes/library';
import { read } from '../storage/database';
import { clearDatabase, DAY, seed } from '../test/database';
import type { MarkdownDocument } from '../types';
import { cardKeys, loadProgress, saveProgress } from './progress';
import Review from './Review';

const TEXT = '# Capitales\n\n¿Francia? :: París\n¿Italia? :: Roma\n';
let doc: MarkdownDocument;

async function open(contenido: string) {
  await clearDatabase();
  doc = await seed({ contenido });
  await startSession();
  await loadThemes();
}

beforeEach(() => open(TEXT));

const press = (name: RegExp) => userEvent.click(screen.getByRole('button', { name }));
const steps = async () => {
  const saved = await loadProgress(doc.id);
  const keys = await cardKeys(['¿Francia?', '¿Italia?']);
  return keys.map((key) => saved[key]?.step);
};

it('pregunta, enseña la respuesta y repite las falladas hasta que se saben', async () => {
  render(<Review />);
  expect(await screen.findByText('¿Francia?')).toBeVisible();
  expect(screen.getByText('Quedan 2')).toBeVisible();
  expect(screen.queryByText('París')).toBeNull();
  await press(/Ver la respuesta/);
  expect(screen.getByText('París')).toBeVisible();
  await press(/No la sabía/);
  expect(screen.getByText('¿Italia?')).toBeVisible();
  expect(screen.queryByText('Roma')).toBeNull();

  // Lo mismo con el teclado. Sin ver la respuesta no se puede contestar.
  await userEvent.keyboard('2');
  expect(screen.getByText('¿Italia?')).toBeVisible();
  await userEvent.keyboard(' ');
  expect(screen.getByText('Roma')).toBeVisible();
  await userEvent.keyboard('2');
  expect(screen.getByText('¿Francia?')).toBeVisible();
  expect(screen.getByText('Queda 1')).toBeVisible();
  await userEvent.keyboard(' 2');
  expect(screen.getByRole('heading', { name: 'Repaso terminado' })).toBeVisible();
  expect(screen.getByText('Has sabido 1 de 2 a la primera.')).toBeVisible();
  expect(screen.getByText('Mañana hay tarjetas que repasar.')).toBeVisible();
  await vi.waitFor(async () => {
    expect(await steps()).toEqual([1, 1]);
  });
});

it('al volver el mismo día no toca ninguna, y se pueden repasar todas', async () => {
  for (const key of await cardKeys(['¿Francia?', '¿Italia?'])) {
    await saveProgress(doc.id, key, { step: 2, due: Date.now() + 3 * DAY, last: Date.now() });
  }
  render(<Review />);
  expect(await screen.findByRole('heading', { name: 'Hoy no toca ninguna' })).toBeVisible();
  expect(screen.getByText('Las próximas tocan en 3 días.')).toBeVisible();
  await press(/Repasarlas todas/);
  expect(screen.getByText('Quedan 2')).toBeVisible();
});

it('sin tarjetas explica cómo escribirlas', async () => {
  await open('texto');
  render(<Review />);
  expect(await screen.findByText('¿Capital de Francia? :: París')).toBeVisible();
});

it('si no se puede guardar, avisa y deja seguir', async () => {
  render(<Review />);
  await screen.findByText('¿Francia?');
  const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
    throw new DOMException('', 'QuotaExceededError');
  });
  await press(/Ver la respuesta/);
  await press(/La sabía/);
  expect(await screen.findByRole('alert')).toHaveTextContent('No se puede guardar tu progreso');
  expect(screen.getByText('¿Italia?')).toBeVisible();
  put.mockRestore();
});

it('dos tarjetas con la misma pregunta no comparten progreso', async () => {
  const [first, second, other] = await cardKeys(['a', 'a', 'b']);
  expect(new Set([first, second, other]).size).toBe(3);
  expect(await cardKeys(['b', 'a'])).toEqual([other, first]);
});

it('el progreso viaja en el backup, gana el último repaso y se borra con el documento', async () => {
  const [france = '', italy = ''] = await cardKeys(['¿Francia?', '¿Italia?']);
  const card = (step: number, last: number) => ({ step, due: last + DAY, last });
  await saveProgress(doc.id, france, card(1, 1000));
  await saveProgress(doc.id, italy, card(4, 1000));
  const backup = await parseBackup((await createBackup()).file);
  if (typeof backup === 'string') throw new Error(backup);
  expect(backup).toMatchObject({ intact: true, unreadable: 0 });
  const restore = () => importBackup(backup, { settings: false, untitled: '', damaged: (name) => name });

  await saveProgress(doc.id, france, card(2, 2000));
  await saveProgress(doc.id, italy, card(0, 500));
  await act(restore);
  expect(await steps()).toEqual([2, 4]);

  await purgeDocuments([doc.id], { onlyTrashed: false });
  expect(await read((tx) => tx.objectStore('meta').get(cardsKey(doc.id)))).toBeUndefined();
  await saveProgress(doc.id, france, card(1, 3000));
  expect(await loadProgress(doc.id)).toEqual({});

  // Vuelve con otro `id`, y sus tarjetas con él.
  await act(restore);
  const [recovered] = await getAllDocuments();
  expect(recovered?.id).not.toBe(doc.id);
  doc = recovered as MarkdownDocument;
  expect(await steps()).toEqual([1, 4]);
});
