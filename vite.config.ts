import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { pwa } from './pwa.config.ts';

// CodeMirror inyecta hojas de estilo en tiempo de ejecución: style-src necesita 'unsafe-inline'.
// Google Identity Services ampliará script-src, connect-src y frame-src en la Fase 6.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https: http: data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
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

export default defineConfig({
  plugins: [react(), cspMeta(), lazyHtmlGrammar(), pwa()],
  build: {
    manifest: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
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
