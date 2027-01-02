import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { loadLibrary } from '../documents/library';
import { startSession } from '../documents/session';
import { reviewDictionaries } from '../i18n/review';
import { loadThemes } from '../themes/library';
import { clearDatabase, seed } from '../test/database';
import Exam from './Exam';
import { buildSheets, linesFor } from './examSheets';
import type { Card } from './loadDeck';
import { pickRandom } from './printExam';

const text = (value: string) => [document.createTextNode(value)];
const card = (question: string, answer: string): Card => ({
  id: question,
  key: question,
  docId: undefined,
  name: '',
  question: text(question),
  answer: text(answer),
});

const print = vi.fn();

beforeEach(async () => {
  print.mockClear();
  await clearDatabase();
  // jsdom no tiene fuentes ni impresión.
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: Promise.resolve() },
  });
  window.print = print;
  document.querySelector('.print-root')?.remove();
});

async function open() {
  await startSession();
  await loadLibrary();
  await loadThemes();
  render(<Exam />);
}

it('imprime las preguntas y las soluciones de los documentos elegidos', async () => {
  await seed({ nombre: 'Arte', contenido: '¿Quién? :: Goya', modificado: 1 });
  await seed({ nombre: 'Geografía', contenido: '¿Francia? :: París\n¿Italia? :: Roma', modificado: 2 });
  await open();
  // Empieza con el documento abierto.
  expect(await screen.findByRole('checkbox', { name: /Geografía 2 tarjetas/ })).toBeChecked();
  const art = screen.getByRole('checkbox', { name: /Arte 1 tarjeta/ });
  expect(art).not.toBeChecked();
  await userEvent.click(screen.getByRole('checkbox', { name: /Geografía/ }));
  const submit = screen.getByRole('button', { name: 'Imprimir o guardar en PDF' });
  await userEvent.click(submit);
  expect(screen.getByRole('alert')).toHaveTextContent('Elige al menos un documento.');

  await userEvent.click(art);
  expect(screen.queryByRole('alert')).toBeNull();
  await userEvent.click(submit);
  await vi.waitFor(() => {
    expect(print).toHaveBeenCalled();
  });
  const [questions, answers] = document.querySelectorAll('.print-root .exam-sheet');
  expect(questions).toHaveTextContent('¿Quién?');
  expect(questions).not.toHaveTextContent('Goya');
  expect(answers).toHaveTextContent('Soluciones: Examen de prueba');
  expect(answers).toHaveTextContent('Goya');
  expect(document.querySelector('.print-root')).not.toHaveTextContent('París');
});

it('las soluciones llevan los mismos números y se pueden quitar', () => {
  const cards = [card('a', '1'), card('b', '2')];
  const r = reviewDictionaries.es;
  const both = buildSheets(cards, { title: 'T', solutions: true }, r);
  const lists = [...both.querySelectorAll('ol')].map((list) =>
    [...list.children].map((item) => item.textContent),
  );
  expect(lists).toEqual([
    ['a', 'b'],
    ['a1', 'b2'],
  ]);
  expect(buildSheets(cards, { title: 'T', solutions: false }, r).querySelectorAll('ol')).toHaveLength(1);
});

it('elige al azar sin repetir, y nunca más de las que hay', () => {
  const cards = ['a', 'b', 'c'].map((name) => card(name, name));
  const ids = (picked: Card[]) => picked.map(({ id }) => id);
  expect(ids(pickRandom(cards, 2, () => 0.99))).toEqual(['c', 'b']);
  expect(ids(pickRandom(cards, 9)).sort()).toEqual(['a', 'b', 'c']);
});

it('deja más sitio para las respuestas largas', () => {
  expect(linesFor(text('sí'))).toBe(2);
  expect(linesFor(text('a'.repeat(100)))).toBe(4);
  expect(linesFor(text('a'.repeat(1000)))).toBe(8);
});

it('sin tarjetas explica cómo escribirlas', async () => {
  await seed({ contenido: 'texto' });
  await open();
  expect(await screen.findByText('¿Capital de Francia? :: París')).toBeVisible();
});
