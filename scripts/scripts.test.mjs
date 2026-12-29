import { expect, it } from 'vitest';
import { initialFiles, totalFiles } from './check-bundle-size.mjs';
import { findEmojis } from './check-emojis.mjs';

const manifest = {
  'index.html': {
    file: 'app.js',
    css: ['app.css'],
    isEntry: true,
    imports: ['_react'],
    dynamicImports: ['src/lazy.ts', 'node_modules/katex/katex.mjs'],
  },
  _react: { file: 'react.js' },
  'src/lazy.ts': { file: 'lazy.js', imports: ['_shared'] },
  _shared: { file: 'shared.js' },
  'node_modules/katex/katex.mjs': {
    file: 'katex.js',
    src: 'node_modules/katex/katex.mjs',
    imports: ['_shared', '_katexOnly'],
  },
  _katexOnly: { file: 'katex-only.js' },
};

it('el bundle inicial solo sigue importaciones estáticas', () => {
  expect(initialFiles(manifest)).toEqual(['app.js', 'app.css', 'react.js']);
});

it('el total incluye workers y lazy, y descuenta solo lo exclusivo de KaTeX y Mermaid', () => {
  const disk = [
    'app.js',
    'app.css',
    'react.js',
    'lazy.js',
    'shared.js',
    'katex.js',
    'katex-only.js',
    'worker.js',
  ];
  expect(totalFiles(manifest, disk)).toEqual([
    'app.js',
    'app.css',
    'react.js',
    'lazy.js',
    'shared.js',
    'worker.js',
  ]);
});

it('falla si no hay entrada', () => {
  expect(() => initialFiles({})).toThrow();
});

it('detecta emojis y permite símbolos de texto', () => {
  const smile = String.fromCodePoint(0x1f600);
  const flag = String.fromCodePoint(0x1f1ea, 0x1f1f8);
  expect(findEmojis(`a\n${smile}\nb ${flag}`)).toEqual([2, 3]);
  expect(findEmojis('ñ 123 # * © ® ™ ± ~')).toEqual([]);
});
