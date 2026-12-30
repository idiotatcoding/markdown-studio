import { expect, it } from 'vitest';
import { hashOf } from './anchor';

it.each([
  ['#secci%C3%B3n', 'sección'],
  ['#100%', '100%'],
  // Bien escrito, pero no es UTF-8.
  ['#a%FF', 'a%FF'],
])('el destino de %s es %s', (href, expected) => {
  const link = document.createElement('a');
  link.setAttribute('href', href);
  expect(hashOf(link)).toBe(expected);
});
