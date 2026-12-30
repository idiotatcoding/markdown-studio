import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { getDraftText, setDraftText } from '../state/draft';
import { TestWorker } from '../test/worker';

const preview = () => screen.getByRole('region', { name: 'Vista previa' });
const { respond } = TestWorker;

afterEach(() => {
  TestWorker.respond = respond;
});

function open(markdown: string) {
  setDraftText(markdown);
  return render(<App />);
}

describe('vista previa', () => {
  it('muestra el documento con formato y sin fallos de accesibilidad', async () => {
    const { container } = open(
      '# Uno\n\n## Dos\n\n- [ ] tarea\n\n> [!NOTE]\n> aviso\n\n```js\nlet a = 1;\n```\n\nfin[^1]\n\n[^1]: nota',
    );
    expect(await within(preview()).findByRole('heading', { name: 'Dos' })).toBeVisible();
    expect(within(preview()).getByText('Nota')).toBeVisible();
    const { violations } = await axe(container);
    expect(violations).toEqual([]);
  });

  it('marca y desmarca la tarea en el editor y conserva el foco', async () => {
    open('intro\n\n> - [ ] uno\n> - [x] dos');
    const box = await within(preview()).findByRole('checkbox', { name: 'uno' });
    box.focus();
    await userEvent.keyboard(' ');
    expect(getDraftText()).toBe('intro\n\n> - [x] uno\n> - [x] dos');
    await waitFor(() => {
      const current = within(preview()).getByRole('checkbox', { name: 'uno' });
      // Es otra: hasta que se monta de nuevo, la vista previa va por detrás y no admite más cambios.
      expect(current).not.toBe(box);
      expect(current).toBeChecked();
      expect(current).toHaveFocus();
    });
    await userEvent.click(within(preview()).getByRole('checkbox', { name: 'dos' }));
    expect(getDraftText()).toBe('intro\n\n> - [x] uno\n> - [ ] dos');
  });

  it('no toca el texto si la vista previa va por detrás del editor', async () => {
    open('- [ ] uno');
    const box = await within(preview()).findByRole('checkbox');
    TestWorker.respond = () => null;
    act(() => {
      setDraftText('nueva línea\n- [ ] uno');
    });
    await userEvent.click(box);
    expect(getDraftText()).toBe('nueva línea\n- [ ] uno');
    expect(box).not.toBeChecked();
  });

  it('copia el código y el ancla de los H2', async () => {
    open('## Mi sección\n\n```\nuno\ndos\n```');
    const user = userEvent.setup();
    await user.click(await within(preview()).findByRole('button', { name: 'Copiar' }));
    expect(await navigator.clipboard.readText()).toBe('uno\ndos');
    expect(within(preview()).getByRole('button', { name: 'Copiado' })).toBeVisible();
    await user.click(
      within(preview()).getByRole('button', { name: 'Copiar el enlace a la sección Mi sección' }),
    );
    expect(await navigator.clipboard.readText()).toBe('#mi-sección');
  });

  it('resalta el código con la gramática de su lenguaje, sin interpretarlo', async () => {
    open('```js\nconst a = "<img src=x>";\n```');
    await waitFor(() => {
      expect(preview().querySelector('.tok-keyword')).toHaveTextContent('const');
    });
    expect(preview().querySelector('img')).toBeNull();
    expect(preview().querySelector('pre')).toHaveTextContent('const a = "<img src=x>";');
  });

  it('dibuja fórmulas y diagramas, y explica un diagrama con errores', async () => {
    open('$x^2$\n\n```mermaid\nflowchart LR\n A --> B\n```\n\n```mermaid\nno existe\n```');
    await waitFor(() => {
      expect(preview().querySelector('.katex math')).not.toBeNull();
    });
    const diagram = await within(preview()).findByRole('img', { name: 'Diagrama' });
    expect(diagram.querySelector('svg')).not.toBeNull();
    expect(await within(preview()).findByText(/No se ha podido dibujar/)).toBeVisible();
    expect(within(preview()).getByText('no existe')).toBeVisible();
  });

  it('sustituye las imágenes rotas o no permitidas por un texto', async () => {
    open('![uno](https://example.com/a.png)\n\n![dos](local.png)');
    expect(await within(preview()).findByText('Imagen no disponible: dos')).toBeVisible();
    act(() => {
      within(preview()).getByAltText('uno').dispatchEvent(new Event('error'));
    });
    expect(within(preview()).getByText('Imagen no disponible: uno')).toBeVisible();
  });

  it('las anclas llevan al destino dentro de la vista previa', async () => {
    open('[ir](#destino)\n\n## Destino');
    await userEvent.click(await within(preview()).findByRole('link', { name: 'ir' }));
    expect(within(preview()).getByRole('heading', { name: 'Destino' })).toHaveFocus();
    expect(location.hash).toBe('');
  });

  it('solo vuelve a montar los bloques que cambian', async () => {
    open('uno\n\ndos');
    const second = await within(preview()).findByText('dos');
    act(() => {
      setDraftText('cambio\n\nnuevo\n\ndos');
    });
    expect(await within(preview()).findByText('nuevo')).toBeVisible();
    expect(within(preview()).getByText('dos')).toBe(second);
    expect(second.closest('.md-block')).toHaveAttribute('data-line', '4');
  });

  it('si falla el renderizador, el editor sigue y se puede reintentar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    TestWorker.respond = ({ token }) => ({ token, ok: false });
    open('uno dos');
    expect(await screen.findByRole('alert')).toHaveTextContent('La vista previa ha fallado');
    expect(screen.getByRole('textbox', { name: 'Editor de Markdown' })).toBeVisible();
    expect(screen.getByText('2 palabras')).toBeVisible();
    TestWorker.respond = respond;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await within(preview()).findByText('uno dos')).toBeVisible();
  });
});
