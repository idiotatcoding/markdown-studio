import { expect, it } from 'vitest';
import { sha256 } from './hash';

// Vectores de FIPS 180-2, y un texto con tildes para comprobar que se codifica en UTF-8.
it.each([
  ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
  ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
  ['ñ', '024bb90888ca89a15a19e9bdd8c712bfb070465fce1ef25e43c170ea44fc5e5f'],
])('SHA-256 de %j', async (text, hash) => {
  expect(await sha256(text)).toBe(`sha256:${hash}`);
});
