import { describe, expect, it } from 'vitest';
import { gfm } from './markdownLanguage';

const blocks = (text: string): string[] => {
  const found: string[] = [];
  const { topNode } = gfm().language.parser.parse(text);
  for (let node = topNode.firstChild; node; node = node.nextSibling) {
    found.push(`${node.name}: ${text.slice(node.from, node.to).replaceAll('\n', '|')}`);
  }
  return found;
};

describe('propiedades en el editor', () => {
  it('no se leen como un encabezado', () => {
    expect(blocks('---\ntitulo: "a"\nfecha: 1\n---\n\n# Uno')).toEqual([
      'FrontMatter: ---|titulo: "a"|fecha: 1|---',
      'ATXHeading1: # Uno',
    ]);
    expect(blocks('---\n---\ntexto')).toEqual(['FrontMatter: ---|---', 'Paragraph: texto']);
  });

  it('sin cierre, terminan en la primera línea en blanco', () => {
    expect(blocks('---\ntitulo: a\n\ntexto')).toEqual(['FrontMatter: ---|titulo: a', 'Paragraph: texto']);
    expect(blocks('---\ntitulo: a')).toEqual(['FrontMatter: ---|titulo: a']);
  });

  it('un separador sigue siéndolo', () => {
    expect(blocks('---\n\ntexto')).toEqual(['HorizontalRule: ---', 'Paragraph: texto']);
    expect(blocks('uno\n\n---\na: b\n---')[1]).toBe('HorizontalRule: ---');
  });
});
