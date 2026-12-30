import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { clearDatabase, seed } from '../test/database';
import * as download from '../ui/download';
import BackupDialog from './BackupDialog';
import { createBackup } from './vault';

beforeEach(async () => {
  await clearDatabase();
  await seed({ nombre: 'Nota', contenido: 'hola' });
});

it('el foco va al informe al importar, y no vuelve a él al hacer otra cosa', async () => {
  vi.spyOn(download, 'downloadBlob').mockImplementation(() => undefined);
  const { file } = await createBackup();
  render(<BackupDialog />);
  await userEvent.upload(screen.getByLabelText('Archivo de backup'), new File([file], 'a.json'));
  await userEvent.click(await screen.findByRole('button', { name: 'Importar backup' }));
  const report = await screen.findByRole('heading', { name: 'Resultado' });
  expect(report).toHaveFocus();

  await userEvent.click(screen.getByRole('checkbox', { name: 'Incluir el historial de versiones' }));
  await userEvent.click(screen.getByRole('button', { name: 'Descargar backup' }));
  await vi.waitFor(() => {
    expect(download.downloadBlob).toHaveBeenCalled();
  });
  expect(report).not.toHaveFocus();
});
