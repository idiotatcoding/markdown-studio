import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { App } from '../App';
import { useDraftText } from '../state/draft';

vi.mock('../state/draft', async (original) => {
  const module = await original<typeof import('../state/draft')>();
  return { ...module, useDraftText: vi.fn(module.useDraftText) };
});

it('si falla la vista previa, el editor y la barra de estado siguen', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.mocked(useDraftText).mockImplementation(() => {
    // Solo falla cuando lo llama la vista previa.
    if (new Error().stack?.includes('PlainPreview')) throw new Error('fallo');
    return 'uno dos';
  });
  render(<App />);
  expect(screen.getByRole('alert')).toHaveTextContent('La vista previa ha fallado');
  expect(screen.getByRole('textbox', { name: 'Editor de Markdown' })).toBeVisible();
  expect(screen.getByText('2 palabras')).toBeVisible();
});
