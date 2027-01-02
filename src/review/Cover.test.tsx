import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { startSession } from '../documents/session';
import { loadThemes } from '../themes/library';
import { clearDatabase, seed } from '../test/database';
import Cover from './Cover';
import { findWords, nextCovered, spoken } from './coverWords';

const TEXT = '# Célula\n\nLa **mitocondria** da energía y el **núcleo** guarda el **ADN**.\n';

async function open(contenido: string) {
  await clearDatabase();
  await seed({ contenido });
  await startSession();
  await loadThemes();
  render(<Cover />);
}

const scrollIntoView = vi.fn();

beforeEach(() => {
  scrollIntoView.mockClear();
  Element.prototype.scrollIntoView = scrollIntoView;
  Element.prototype.scrollTo = vi.fn();
});

const button = (name: string | RegExp) => screen.getByRole('button', { name });

it('tapa las negritas y las destapa al pulsarlas o con el teclado', async () => {
  await open(TEXT);
  const first = await screen.findByRole('button', { name: 'Tapada, 1 de 3' });
  expect(screen.getByText('Quedan 3')).toBeVisible();
  await userEvent.click(first);
  expect(button('mitocondria')).toBe(first);
  expect(screen.getByRole('status')).toHaveTextContent('1 de 3: mitocondria');
  button('Tapada, 2 de 3').focus();
  await userEvent.keyboard(' ');
  expect(button('núcleo')).toHaveFocus();
  await userEvent.keyboard('{Enter}');
  expect(button('Tapada, 2 de 3')).toHaveFocus();
  expect(screen.getByRole('status')).toHaveTextContent('Tapada, 2 de 3');
  expect(screen.getByText('Quedan 2')).toBeVisible();
});

it('destapa la siguiente desde la última tocada, y al acabar tapa todas otra vez', async () => {
  await open(TEXT);
  await userEvent.click(await screen.findByRole('button', { name: 'Tapada, 2 de 3' }));
  await userEvent.click(button('Destapar la siguiente'));
  expect(button('ADN')).toBeVisible();
  await userEvent.click(button('Destapar la siguiente'));
  expect(button('mitocondria')).toBeVisible();
  expect(screen.getByText('Todo destapado', { selector: 'span' })).toBeVisible();
  // El foco no se pierde: el mismo botón pasa a hacer lo siguiente.
  expect(button('Tapar todas')).toHaveFocus();
  await userEvent.click(button('Tapar todas'));
  expect(screen.getByText('Quedan 3', { selector: 'span' })).toBeVisible();
  await userEvent.click(button('Destapar todas'));
  expect(button('Tapar todas')).toHaveFocus();
});

it('si la siguiente no se ve, primero lleva hasta ella', async () => {
  await open(TEXT);
  const first = await screen.findByRole('button', { name: 'Tapada, 1 de 3' });
  const far = vi.spyOn(first, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 5000, 10, 10));
  await userEvent.click(button('Destapar la siguiente'));
  expect(first).toHaveAccessibleName('Tapada, 1 de 3');
  expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
  far.mockRestore();
  await userEvent.click(button('Destapar la siguiente'));
  expect(first).toHaveAccessibleName('mitocondria');
});

it('sin negritas explica cómo ponerlas', async () => {
  await open('texto');
  expect(await screen.findByText('La capital de Francia es **París**.')).toBeVisible();
});

it('no tapa títulos, enlaces ni textos vacíos', () => {
  const root = document.createElement('div');
  root.innerHTML =
    '<h2><strong>a</strong></h2><a href="#"><strong>b</strong></a><strong> </strong>' +
    '<strong>c <a href="#">d</a></strong><p><strong>e <b>f</b></strong></p>';
  expect(findWords(root).map((word) => word.textContent)).toEqual(['e f']);
});

it('una fórmula se dice una sola vez, como se escribe', () => {
  const word = document.createElement('span');
  word.innerHTML =
    '<span class="katex"><math><mi>x</mi><mn>2</mn><annotation>x^2</annotation></math>' +
    '<span class="katex-html">x2</span></span> es <img alt="un gato">';
  expect(spoken(word)).toBe('x^2 es un gato');
});

it('al llegar al final sigue por el principio', () => {
  expect(nextCovered(new Set([4, 0, 2]), 2)).toBe(4);
  expect(nextCovered(new Set([0, 2]), 4)).toBe(0);
  expect(nextCovered(new Set(), 4)).toBeUndefined();
});
