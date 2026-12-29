import { describe, expect, it } from 'vitest';
import { replaceImages, resolvePath } from './images';

describe('imágenes de los archivos importados', () => {
  it.each([
    ['foto.png', 'a/b', 'a/b/foto.png'],
    ['./img/mi%20foto.png?v=1', 'a', 'a/img/mi foto.png'],
    ['../img/foto.png', 'a/b', 'a/img/foto.png'],
    ['/img/foto.png', 'a/b', 'img/foto.png'],
    ['100%.png', '', '100%.png'],
    ['../foto.png', '', null],
    ['https://a.com/foto.png', 'a', null],
    ['asset:abc', 'a', null],
    ['//a.com/foto.png', 'a', null],
  ])('%s desde «%s»', (target, folder, expected) => {
    expect(resolvePath(target, folder)).toBe(expected);
  });

  it('solo cambia lo que se encuentra', async () => {
    const text = [
      '![a [b\\]](img/a.png "título") y ![no](otra.png)',
      '<p><img width="3" src="img/a.png"></p>',
      '[ref]: <img/a.png> "x"',
      '![[a.png|300]] y [enlace](img/a.png)',
    ].join('\n');
    const find = (target: string, wiki: boolean) =>
      Promise.resolve(target === (wiki ? 'a.png' : 'img/a.png') ? 'asset:1' : null);
    expect(await replaceImages(text, find)).toBe(
      [
        '![a [b\\]](asset:1 "título") y ![no](otra.png)',
        '<p><img width="3" src="asset:1"></p>',
        '[ref]: asset:1 "x"',
        '![a](asset:1) y [enlace](img/a.png)',
      ].join('\n'),
    );
  });
});
