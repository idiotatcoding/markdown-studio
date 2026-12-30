import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { getDraftText, setDraftText } from '../state/draft';

const failing = vi.hoisted(() => ({ editor: false, settings: false }));

vi.mock('../editor/MarkdownEditor', async (original) => {
  const module = await original<typeof import('../editor/MarkdownEditor')>();
  const { MarkdownEditor } = module;
  return {
    ...module,
    MarkdownEditor: (props: Parameters<typeof MarkdownEditor>[0]) => {
      if (failing.editor) throw new Error('fallo del editor');
      return <MarkdownEditor {...props} />;
    },
  };
});

vi.mock('../shell/PreferenceSelects', async (original) => {
  const module = await original<typeof import('../shell/PreferenceSelects')>();
  return {
    ...module,
    LocaleSelect: (props: { id: string }) => {
      if (failing.settings) throw new Error('fallo de la ventana');
      return <module.LocaleSelect {...props} />;
    },
  };
});

beforeEach(() => {
  failing.editor = false;
  failing.settings = false;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('aislamiento de fallos', () => {
  it('si falla el editor, se sigue escribiendo y al reintentar vuelve con el texto', async () => {
    setDraftText('texto previo');
    failing.editor = true;
    render(<App />);
    const fallback = screen.getByRole('textbox', { name: 'Editor de Markdown' });
    expect(fallback).toHaveValue('texto previo');
    await userEvent.type(fallback, ' y nuevo');
    expect(getDraftText()).toBe('texto previo y nuevo');
    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Vista previa' })).toHaveTextContent('y nuevo');
    });

    failing.editor = false;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(screen.getByRole('textbox')).toHaveTextContent('texto previo y nuevo');
  });

  it('si falla una ventana, se puede cerrar y el resto sigue', async () => {
    failing.settings = true;
    render(<App />);
    const [settings] = screen.getAllByRole('button', { name: 'Ajustes' });
    if (settings) await userEvent.click(settings);
    expect(await screen.findByRole('alert')).toHaveTextContent('Esta ventana ha fallado');
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    act(() => {
      setDraftText('sigue');
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('textbox')).toBeVisible();
  });
});
