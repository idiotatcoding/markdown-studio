# ADR 0007: verificación final

- Estado: aceptado
- Fecha: 2026-12-29
- Alcance: Fase 7 de la [especificación original](https://github.com/idiotatcoding/markdown-studio/blob/v1.0.0/prompt-markdown-studio.md)

## Qué se ha hecho

Se ha repasado cada requisito de la especificación frente al código, a las pruebas y a la aplicación compilada, abierta en Chromium a 1440, 1024, 820, 390 y 320 px, en claro y en oscuro.

- **Corregido:** `Ctrl+Shift+Z` no rehacía en Windows, porque CodeMirror solo lo asocia en macOS y Linux.
- **Corregido:** si se pedía sincronizar mientras se resolvía un conflicto, la petición podía perderse hasta la siguiente sincronización automática. Ahora espera a que termine la decisión.
- **Añadido:** pruebas de deshacer y rehacer, de listas continuadas y de SHA-256 con valores conocidos. Antes SHA-256 solo se probaba a través del backup.

## Criterios de aceptación

| Criterio | Dónde se comprueba |
| --- | --- |
| Móvil, tablet y escritorio | `e2e/`, con tres tamaños de pantalla |
| Sin conexión | `e2e/pwa.spec.ts` |
| GFM, tareas, índice y más de 100 KB | `src/renderer/markdown.test.ts`, `src/preview/PreviewPane.test.tsx` |
| XSS y URLs | `src/renderer/sanitize.test.ts`, `e2e/preview.spec.ts` |
| SHA-256 | `src/storage/hash.test.ts` |
| Frontmatter | `src/frontmatter/frontmatter.test.ts` |
| WikiLinks | `src/navigation/`, `e2e/navigation.spec.ts` |
| Expresiones regulares | `src/search/search.test.ts` |
| Versiones, papelera y lápidas | `src/documents/repository.test.ts` |
| Concurrencia | `src/documents/session.test.ts` |
| Estadísticas | `src/state/state.test.ts` |
| Importación | `src/documents/importFiles.test.ts` |
| Recordatorio de backup | `src/backup/backup.test.ts` |
| Borrado definitivo entre dispositivos, los diez casos | `src/sync/engine.test.ts`; la restauración, también en `src/backup/backup.test.ts` |
| Teclado, skip-link, movimiento reducido y contraste | `e2e/shell.spec.ts` |
| Umbrales de Lighthouse | `lighthouserc.json` (móvil) y `lighthouserc.desktop.json` |
| Tamaño y emojis | `scripts/`, en la CI |

## Diferencias con la especificación

- **`frontmatter` en el modelo:** existe el campo, pero no se rellena (ADR 0006, punto 11).

## Presupuesto

| Medida | Límite | Fase 7 |
| --- | --- | --- |
| Inicial | 250 KB | 247,2 KB |
| Total | 900 KB | 884,4 KB |

## Sin verificar

- El acceso real con Google, que necesita un identificador de cliente.
- Firefox, Safari y dispositivos reales con Android, iOS, Windows o macOS.
- Los lectores de pantalla: se han usado axe y pruebas de teclado.
- La instalación y "Abrir con" desde un sistema operativo.
- El agotamiento de la cuota en un dispositivo real: se simula el error.
