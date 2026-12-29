import type { PluginOption } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Único punto de contacto con `vite-plugin-pwa`, que está en mantenimiento. Genera el manifest y
 * `sw.js`; el registro y el aviso de actualización son propios (`src/pwa`). Para sustituirlo basta
 * con generar esos dos archivos de otra forma.
 */
export function pwa(): PluginOption {
  return VitePWA({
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
      // Todo, también lenguajes, KaTeX y Mermaid: sin conexión no puede faltar ninguna función.
      // De las fuentes basta woff2, que admiten todos los navegadores con service worker.
      globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      navigateFallback: '/index.html',
      navigateFallbackDenylist: [/\.\w+$/],
      clientsClaim: true,
      cleanupOutdatedCaches: true,
      inlineWorkboxRuntime: true,
      sourcemap: false,
      // Sin `runtimeCaching`: nada de otros servidores, tampoco de Google, se guarda en caché.
    },
  });
}
