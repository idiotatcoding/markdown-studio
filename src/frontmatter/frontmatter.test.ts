import { describe, expect, it } from 'vitest';
import { renderMarkdown } from '../renderer/markdown';
import { es } from '../i18n/es';
import { findFrontmatter } from './block';
import { addProperty, parseProperties, removeProperty, setProperty } from './yaml';

const labels = { callouts: es.callouts, footnotes: '', footnoteBack: '' };

describe('bloque de frontmatter', () => {
  it.each([
    ['---\ntitle: a\n---\n# Hola', true],
    ['---  \ntitle: a\n---', true],
    ['---\ntitle: a\n--- \n\n# Hola', true],
    ['---\ntitle: a\n# Hola', false],
    ['---\n\ntitle: a\n---\n', false],
    ['---\ntexto\n---\n', false],
    ['\n---\ntitle: a\n---\n', false],
    ['# Hola\n\n---\na: b\n---\n', false],
    ['---\ntítulo: title\n---\n# Hola', true],
    ['---\n# title\n# otro\ntags: [a]\n---\n# Hola', true],
    ['---\n"mi title": a\n---\n', true],
    ['---\n---\n# Hola', true],
    ['---\n# title\n---\n', false],
    ['---\n\n---\ntitle', false],
    ['', false],
  ])('%j coincide con lo que oculta la vista previa', (text, expected) => {
    const block = findFrontmatter(text);
    expect(block !== null).toBe(expected);
    const html = renderMarkdown(text, labels).map(({ unsafeHtml }) => unsafeHtml).join('');
    expect(/title|a: b|texto/.test(html)).toBe(!expected && text !== '');
    if (block) expect(text.slice(block.from, block.to)).toBe(block.yaml);
  });
});

const YAML = `# datos
title: "Uno: dos"  # el título
date: 2026-01-02
draft: true
count: 3
tags: [a, "b c"] # lista
list:
  - x
  - 2

# aviso
author:
  name: Ana
empty:
text: |
  una
  # dos
last: 'fin'`;

describe('propiedades', () => {
  it('distingue cada tipo', () => {
    const parsed = parseProperties(YAML);
    expect(parsed.ok && parsed.properties.map(({ key, kind, value }) => [key, kind, value])).toEqual([
      ['title', 'text', 'Uno: dos'],
      ['date', 'text', '2026-01-02'],
      ['draft', 'boolean', true],
      ['count', 'text', 3],
      ['tags', 'list', ['a', 'b c']],
      ['list', 'list', ['x', 2]],
      ['author', 'other', { name: 'Ana' }],
      ['empty', 'text', null],
      ['text', 'text', 'una\n# dos\n'],
      ['last', 'text', 'fin'],
    ]);
  });

  it.each([
    ['title', 'Otro', '"Uno: dos"', '"Otro"'],
    ['date', '2027-03-04', '2026-01-02', '2027-03-04'],
    ['draft', false, 'draft: true', 'draft: false'],
    ['count', 12, 'count: 3', 'count: 12'],
    ['count', '12', 'count: 3', 'count: "12"'],
    ['count', 'a: b', 'count: 3', 'count: "a: b"'],
    ['tags', ['a', 'true', 'x]'], '[a, "b c"]', '[a, "true", "x]"]'],
    ['tags', [], '[a, "b c"]', '[]'],
    ['list', ['x', 2, '- y'], '  - x\n  - 2', '  - x\n  - 2\n  - "- y"'],
    ['list', [], 'list:\n  - x\n  - 2', 'list: []'],
    ['empty', 'algo', 'empty:', 'empty: algo'],
    ['text', 'corto', 'text: |\n  una\n  # dos', 'text: corto'],
    ['text', 'dos\nlíneas', 'text: |\n  una\n  # dos', 'text: "dos\\nlíneas"'],
    ['last', "l'agua", "'fin'", "l'agua"],
  ])('cambia %s por %j sin tocar lo demás', (key, value, before, after) => {
    expect(YAML).toContain(before);
    expect(setProperty(YAML, key, value)).toBe(YAML.replace(before, after));
  });

  it('quita y añade propiedades', () => {
    expect(removeProperty(YAML, 'author')).toBe(YAML.replace('author:\n  name: Ana\n', ''));
    expect(removeProperty(YAML, 'last')).toBe(YAML.replace("\nlast: 'fin'", ''));
    expect(removeProperty('a: 1', 'a')).toBe('');
    expect(addProperty('a: 1', 'b', '[x, y]')).toBe('a: 1\nb: [x, y]');
    expect(addProperty('a: 1', 'b', 'true')).toBe('a: 1\nb: true');
    expect(addProperty('a: 1', 'b', 'hola: mundo')).toBe('a: 1\nb: "hola: mundo"');
    expect(addProperty('a: 1', 'b', '')).toBe('a: 1\nb:');
    expect(addProperty('', 'año', '2026')).toBe('año: 2026');
  });

  it('dice en qué línea está el error y no cambia un YAML dañado', () => {
    expect(parseProperties('a: 1\nb: [1')).toEqual({ ok: false, line: 2 });
    expect(parseProperties('a: 1\na: 2')).toEqual({ ok: false, line: 2 });
    expect(parseProperties('- a')).toEqual({ ok: false, line: null });
    expect(setProperty('a: [1', 'a', 'x')).toBeNull();
  });

  it('deja para el modo en crudo lo que no cabe en un campo', () => {
    const parsed = parseProperties('a: &x 1\nb: *x\nc: !!str 2\nd: ["1,2"]\n"e f": 1\n<<: {g: 1}');
    expect(parsed.ok && parsed.properties.map(({ key, kind }) => [key, kind])).toEqual([
      ['a', 'other'],
      ['b', 'other'],
      ['c', 'other'],
      ['d', 'other'],
      ['e f', 'text'],
      ['<<', 'other'],
    ]);
  });
});
