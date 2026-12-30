import { describe, expect, it } from 'vitest';
import { readCover } from '../export/cover';
import { signTitle, type Slide, splitSlides } from './slides';

const split = (html: string): Slide[] => {
  const main = document.createElement('main');
  main.innerHTML = html;
  return splitSlides(main);
};
const texts = (html: string) => split(html).map((slide) => slide.map((block) => block.textContent).join(' '));

describe('diapositivas', () => {
  it('se separan por los encabezados 1 y 2', () => {
    expect(texts('<h1>A</h1><p>a</p><h2>B</h2><h3>b</h3><h2>C</h2>')).toEqual(['A a', 'B b', 'C']);
  });

  it('con separadores, solo por ellos', () => {
    expect(texts('<h1>A</h1><h2>B</h2><hr><p>c</p><hr><hr><p>d</p>')).toEqual(['A B', 'c', 'd']);
  });

  it('las notas al pie van en la última y las vacías desaparecen', () => {
    const html = '<p>a</p><hr><p> </p><hr><p><img></p><section class="md-footnotes">n</section>';
    expect(texts(html)).toEqual(['a', '', 'n']);
    expect(split('')).toEqual([]);
  });

  it('la primera lleva la firma si el documento dice quién lo ha hecho', () => {
    const slides = split('<h1>A</h1><h2>B</h2>');
    const cover = (yaml: string) => readCover(`---\n${yaml}\n---\n`, 'es');
    expect(signTitle(slides, cover('autor: Ada\nasignatura: Física'))?.at(-1)?.textContent).toBe('Ada · Física');
    expect(signTitle(slides, cover('asignatura: Física'))).toBeNull();
    expect(signTitle(split('<p>x</p>'), cover('autor: Ada'))).toBeNull();
  });
});
