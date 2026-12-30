import { act, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { loadLibrary } from '../documents/library';
import { startSession } from '../documents/session';
import { dialog, openDialog } from '../state/dialog';
import { clearDatabase, seed } from '../test/database';
import ReceivedDialog from './ReceivedDialog';

it('si llega otro enlace mientras se abre la copia, su ventana no se cierra', async () => {
  await clearDatabase();
  const doc = await seed({ nombre: 'Ejercicio' });
  await startSession();
  await loadLibrary();
  const shared = { nombre: 'Ejercicio', contenido: '# Uno', temaId: 'swiss' };
  openDialog({ name: 'received', shared, copy: doc.id });
  render(<ReceivedDialog shared={shared} copy={doc.id} />);
  const next = { name: 'received', shared: null } as const;
  await act(async () => {
    screen.getByRole('button', { name: 'Abrir mi copia' }).click();
    openDialog(next);
    await new Promise((resolve) => setTimeout(resolve, 100));
  });
  expect(dialog.get()).toBe(next);
});
