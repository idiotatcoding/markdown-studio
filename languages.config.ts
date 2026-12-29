import type { Plugin } from 'vite';

/** Desde la raíz del proyecto, como lo entiende Vite. */
const LIGHT = '/src/editor/lightLanguages.ts';
const RARE = 'virtual:rare-languages';
const MODES = '@codemirror/legacy-modes/mode/';

/** Lenguajes que se descargan cada uno por su cuenta. Los demás van juntos: se comprimen mejor. */
const COMMON = new Set(
  (
    'clike clojure cmake diff dockerfile erlang fortran groovy haskell http julia lua mathematica ' +
    'nginx octave pascal perl powershell properties protobuf python r ruby sas scheme shell stex ' +
    'swift tcl toml vb verilog vhdl'
  ).split(' '),
);

/** Gramáticas que duplican lo que ya hace otra. */
const REPLACED: readonly (readonly [from: string, to: string])[] = [
  ["import('@codemirror/lang-cpp')", `import('${LIGHT}')`],
  ["import('@codemirror/lang-java')", `import('${LIGHT}')`],
  ["import('@codemirror/lang-rust')", `import('${LIGHT}')`],
  [`import('${MODES}css').then(m => legacy(m.gss))`, "import('@codemirror/lang-css').then(m => m.css())"],
  [`import('${MODES}sql').then(m => legacy(m.esper))`, "sql('StandardSQL')"],
];

/** Código de `@codemirror/language-data` con menos descargas, y el módulo que junta las raras. */
export function slimLanguages(code: string): { code: string; rare: string } {
  for (const [from, to] of REPLACED) {
    if (!code.includes(from)) throw new Error(`language-data ha cambiado: no está ${from}`);
    code = code.replaceAll(from, to);
  }
  const rare = new Map<string, string>();
  code = code.replace(
    /import\('@codemirror\/legacy-modes\/mode\/([\w-]+)'\)\.then\(m => legacy\(m\.(\w+)/g,
    (text, file: string, name: string) => {
      if (COMMON.has(file)) return text;
      rare.set(name, file);
      return `import('${RARE}').then(m => legacy(m.${name}`;
    },
  );
  if (rare.size === 0) throw new Error('language-data ha cambiado: no hay lenguajes que juntar');
  const lines = [...rare].map(([name, file]) => `export { ${name} } from '${MODES}${file}';`);
  return { code, rare: lines.join('\n') };
}

/** Solo en build: en desarrollo y en las pruebas unitarias se usa el paquete tal cual. */
export function leanLanguages(): Plugin {
  let rare = '';
  return {
    name: 'lean-languages',
    apply: 'build',
    enforce: 'pre',
    resolveId: (source) => (source === RARE ? RARE : null),
    load: (id) => (id === RARE ? rare : null),
    transform(code, id) {
      if (!/@codemirror[\\/]language-data[\\/]dist[\\/]index\.js/.test(id)) return null;
      const slim = slimLanguages(code);
      ({ rare } = slim);
      return { code: slim.code, map: null };
    },
  };
}
