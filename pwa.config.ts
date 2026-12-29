import type { PluginOption } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { offlineExtras } from './extras.config.ts';

/**
 * Único punto de contacto con `vite-plugin-pwa`, que está en mantenimiento. Genera el manifest y
 * `sw.js`; el registro y el aviso de actualización son propios (`src/pwa`). Para sustituirlo basta
 * con generar esos dos archivos de otra forma.
 */
export function pwa(): PluginOption {
  const { plugin, isExtra } = offlineExtras();
  const worker = VitePWA({
    registerType: 'prompt',
    injectRegister: false,
    manifest: {
      id: '/',
      name: 'Markdown Studio',
      short_name: 'Markdown',
      description: 'Editor Markdown privado para notas y documentación.',
      lang: 'es',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      theme_color: '#1d6fe2',
      background_color: '#1b2432',
      categories: ['productivity', 'utilities'],
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
      ],
      file_handlers: [{ action: '/', accept: { 'text/markdown': ['.md', '.markdown'] } }],
      // Los archivos llegan a la ventana abierta, sin recargarla ni perder el historial de deshacer.
      launch_handler: { client_mode: 'focus-existing' },
    },
    workbox: {
      // De las fuentes basta woff2, que admiten todos los navegadores con service worker.
      globPatterns: ['**/*.{js,css,html,svg,png,woff2}', 'extras.json'],
      // Lenguajes, KaTeX, Mermaid y las fuentes de otros temas se descargan después: ver ADR 0013.
      manifestTransforms: [
        (entries) => ({ manifest: entries.filter(({ url }) => !isExtra(url)), warnings: [] }),
      ],
      navigateFallback: '/index.html',
      navigateFallbackDenylist: [/\.\w+$/],
      clientsClaim: true,
      cleanupOutdatedCaches: true,
      inlineWorkboxRuntime: true,
      sourcemap: false,
      // Solo lo propio que no se guardó al instalarse, la primera vez que se usa. El nombre lleva el
      // hash: nunca cambia. Nada de otros servidores, tampoco de Google, se guarda en caché.
      runtimeCaching: [
        {
          urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/assets/'),
          handler: 'CacheFirst',
          options: {
            cacheName: 'extras',
            cacheableResponse: { statuses: [200] },
            matchOptions: { ignoreVary: true },
          },
        },
      ],
    },
  });
  return [plugin, worker];
}
