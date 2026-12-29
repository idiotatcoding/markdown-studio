import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { pwa } from './pwa.config.ts';

// CodeMirror inyecta hojas de estilo en tiempo de ejecución: style-src necesita 'unsafe-inline'.
// De Google solo se admite Identity Services y la API de Drive, que se usan si se activa.
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://accounts.google.com/gsi/client",
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "img-src 'self' https: http: data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' https://accounts.google.com/gsi/ https://www.googleapis.com https://oauth2.googleapis.com/revoke",
  'frame-src https://accounts.google.com/gsi/',
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/** Solo en build: el servidor de desarrollo de Vite necesita scripts en línea. */
function cspMeta(): Plugin {
  return {
    name: 'csp-meta',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
        injectTo: 'head-prepend',
      },
    ],
  };
}

/**
 * lang-markdown arrastra las gramáticas de HTML, CSS y JavaScript al bundle inicial.
 * En el build recibe un sustituto y las reales se cargan bajo demanda.
 */
function lazyHtmlGrammar(): Plugin {
  const stub = fileURLToPath(new URL('./src/editor/langHtmlStub.ts', import.meta.url));
  return {
    name: 'lazy-html-grammar',
    apply: 'build',
    enforce: 'pre',
    resolveId: (source, importer) =>
      source === '@codemirror/lang-html' && importer?.includes('@codemirror/lang-markdown')
        ? stub
        : null,
  };
}

const SHARED =
  /[\\/]src[\\/](state[\\/]|storage[\\/](database|hash)|i18n[\\/](index|es|en)\.|documents[\\/](actions|changes|filters|library|model|repository|session)\.|navigation[\\/]shortcuts|sync[\\/]state|themes[\\/]library|ui[\\/](Dialog|IconButton|download|icon|lazy)\.)/;

const RARE_LANGUAGES =
  /legacy-modes[\\/]mode[\\/](?!(clike|clojure|cmake|css|diff|dockerfile|erlang|fortran|groovy|haskell|http|javascript|jinja2|julia|lua|mathematica|nginx|octave|pascal|perl|powershell|properties|protobuf|python|r|ruby|sas|sass|scheme|shell|simple-mode|sql|stex|swift|tcl|toml|verilog|vb|vhdl|xml|yaml)\.)/;

export default defineConfig({
  plugins: [react(), cspMeta(), lazyHtmlGrammar(), pwa()],
  build: {
    manifest: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // Lo que comparten la entrada y casi todo lo demás: junto se comprime mejor.
            { name: 'app', test: SHARED },
            // Lo mismo con los lenguajes que casi nadie usa. Los habituales van cada uno aparte.
            { name: 'rare-languages', test: RARE_LANGUAGES },
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'icons', test: /node_modules[\\/]lucide-react[\\/]/ },
            { name: 'dompurify', test: /node_modules[\\/]dompurify[\\/]/ },
            {
              name: 'codemirror',
              priority: 2,
              test: /node_modules[\\/](codemirror|@codemirror[\\/](state|view|language|commands|autocomplete|lint)|@lezer[\\/](common|highlight)|style-mod|w3c-keyname|crelt|@marijn)[\\/]/,
            },
            {
              name: 'highlight',
              priority: 1,
              test: /node_modules[\\/](@codemirror[\\/]lang-markdown|@lezer[\\/]markdown)[\\/]/,
            },
          ],
        },
      },
    },
  },
  worker: { format: 'es' },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs'],
    setupFiles: ['src/test/setup.ts'],
    restoreMocks: true,
    // La exportación incrusta esta hoja: las pruebas necesitan su contenido.
    css: { include: /themes\/document\.css/ },
  },
});
