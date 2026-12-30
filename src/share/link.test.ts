import { describe, expect, it } from 'vitest';
import { transform } from '../storage/transform';
import { createLink, LONG_LINK, readLink } from './link';

const doc = { nombre: 'Práctica 1: ñandú', contenido: '# Hola\n\n¿Qué tal? \u{1f600} 日本', temaId: 'imprenta' };
const hashOf = (link: string) => new URL(link).hash;

describe('enlace con el documento dentro', () => {
  it('se lee igual que se escribió', async () => {
    const link = await createLink(doc);
    expect(link).toMatch(/^http:\/\/localhost:\d+\/#doc=[\w-]+$/);
    expect(await readLink(hashOf(link))).toEqual(doc);
    // Algunas aplicaciones cambian el signo igual o añaden el punto final de la frase.
    expect(await readLink(`${hashOf(link).replace('=', '%3D')}.`)).toEqual(doc);
  });

  it('un texto de varias páginas sigue siendo corto', async () => {
    const words = 'el agua sube por la raíz hasta las hojas y sale como vapor cuando hace calor'.split(' ');
    const contenido = Array.from({ length: 2000 }, (_, n) => words[(n * n + 3 * n) % words.length]).join(' ');
    expect((await createLink({ ...doc, contenido })).length).toBeLessThan(LONG_LINK);
  });

  it('cortado, cambiado o vacío no se abre', async () => {
    const hash = hashOf(await createLink(doc));
    expect(await readLink(hash.slice(0, -3))).toBeNull();
    expect(await readLink(hash.slice(0, 40))).toBeNull();
    const middle = hash.charAt(40) === 'A' ? 'B' : 'A';
    expect(await readLink(hash.slice(0, 40) + middle + hash.slice(41))).toBeNull();
    expect(await readLink('#doc=')).toBeNull();
    expect(await readLink('#main')).toBeNull();
  });

  it('no se fía de lo que lleva', async () => {
    const link = await createLink({ nombre: ' a\u0000\nb ', contenido: 'x\r\ny', temaId: 'constructor' });
    expect(await readLink(hashOf(link))).toEqual({ nombre: 'a b', contenido: 'x\ny', temaId: 'suizo' });
    expect(await readLink(hashOf(await createLink({ ...doc, nombre: '  ' })))).toBeNull();
    const pack = async (text: string) => {
      const bytes = await transform(new TextEncoder().encode(text), new CompressionStream('deflate'));
      return `#doc=${btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')}`;
    };
    expect(await readLink(await pack('null'))).toBeNull();
    expect(await readLink(await pack('{"n":1,"t":"a"}'))).toBeNull();
    // Unos pocos KB que ocuparían 5 MB.
    expect(await readLink(await pack(`{"n":"a","t":"${' '.repeat(5_000_000)}"}`))).toBeNull();
  });

  it('no crea lo que después no podría leer', async () => {
    await expect(createLink({ ...doc, contenido: ' '.repeat(3_000_000) })).rejects.toThrow(RangeError);
  });
});
