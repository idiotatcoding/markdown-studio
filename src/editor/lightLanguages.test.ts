import { readFileSync } from 'node:fs';
import type { LanguageSupport } from '@codemirror/language';
import { classHighlighter, highlightCode } from '@lezer/highlight';
import { describe, expect, it } from 'vitest';
import { slimLanguages } from '../../languages.config.ts';
import { cpp, java, rust } from './lightLanguages';

/** Palabras con cada clase. */
function classes({ language }: LanguageSupport, code: string, name: string): string[] {
  const found: string[] = [];
  highlightCode(
    code,
    language.parser.parse(code),
    classHighlighter,
    (text, className) => {
      if (className.split(' ').includes(name)) found.push(text);
    },
    () => undefined,
  );
  return found;
}

describe('gramáticas ligeras', () => {
  it('distinguen los tipos propios, las palabras clave, las cadenas y los comentarios', () => {
    const c = 'class Pila : Base<int> { const char s = "a"; }; // fin\nPila p = MAX;';
    expect(classes(cpp(), c, 'tok-typeName')).toEqual(['Pila', 'Base', 'int', 'char', 'Pila']);
    expect(classes(cpp(), c, 'tok-keyword')).toEqual(['class', 'const']);
    expect(classes(cpp(), c, 'tok-string')).toEqual(['"a"']);
    expect(classes(cpp(), c, 'tok-comment')).toEqual(['// fin']);

    const j = 'final class Pila<T> { List<String> x = null; int MAX = 1; }';
    expect(classes(java(), j, 'tok-typeName')).toEqual(['Pila', 'T', 'List', 'String', 'int']);

    const r = 'struct Punto { x: f64 }\nfn main() { let m: HashMap<String, i32> = HashMap::new(); }';
    expect(classes(rust(), r, 'tok-typeName')).toEqual([
      'Punto',
      'f64',
      'HashMap',
      'String',
      'i32',
      'HashMap',
    ]);
    expect(classes(rust(), r, 'tok-keyword').map((word) => word.trim())).toEqual(['struct', 'fn', 'let']);
  });

  it('el build cambia cómo se descargan los lenguajes, no cuáles hay', async () => {
    const original = readFileSync('node_modules/@codemirror/language-data/dist/index.js', 'utf8');
    const { code, rare } = slimLanguages(original);
    const names = (text: string) => text.match(/name: "[^"]+"/g);
    expect(names(code)).toEqual(names(original));
    const exported = [...rare.matchAll(/export \{ (\w+) \} from '@codemirror\/legacy-modes\/mode\/([\w-]+)'/g)];
    expect(exported.length).toBeGreaterThan(60);
    for (const [, name = '', file = ''] of exported) {
      const url = `../../node_modules/@codemirror/legacy-modes/mode/${file}.js`;
      expect(await import(/* @vite-ignore */ url)).toHaveProperty(name);
    }
    expect(() => slimLanguages('')).toThrow('language-data ha cambiado');
  });
});
