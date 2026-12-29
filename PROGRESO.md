# Progreso

## Fase 1: base (completa)

- Herramientas: Vite, TypeScript estricto, ESLint, Vitest y Playwright.
- CI: tipos, lint, tests, build, `npm audit`, tamaño del bundle, emojis, Playwright y Lighthouse.
- Interfaz adaptable de 320 px a escritorio, temas claro, oscuro y sistema, `es` y `en`, iconos y Error Boundaries.
- Contratos de tipos y [ADR 0001](docs/adr/0001-base.md), con las cifras del bundle.

## Fase 2: editor y vista previa (completa)

- Vista previa en un worker, saneada y por bloques: GFM, tareas sincronizadas, notas al pie, callouts, código con `Copiar`, ancla en `H2`, imágenes rotas, KaTeX y Mermaid bajo demanda, y scroll sincronizado.
- Editor: barra de herramientas, comandos con `/`, plantillas, pegado inteligente, imágenes en IndexedDB y modos Focus y Typewriter.
- [ADR 0002](docs/adr/0002-editor-y-vista-previa.md), con las cifras de tamaño y rendimiento.

WikiLinks, el panel de frontmatter y los atajos de vista (`Ctrl+E`, `Ctrl+1/2/3`) son de la Fase 6.

## Pendiente

- Fase 3: documentos, persistencia, importación, búsqueda, snapshots, backup y recordatorio.
- Fase 4: temas y exportación.
- Fase 5: PWA, "Abrir con", offline y rendimiento. La pulsación con 100 KB y CPU 4x tarda unos 37 ms (p95) y el objetivo es 16 ms; ya ocurría en la Fase 1.
- Fase 6: paleta, apertura rápida, índice, WikiLinks, frontmatter y Google Drive.
- Fase 7: verificación final y `README.md`.

## Decisiones abiertas

- Ninguna. El PR 3 (borrado definitivo) ya está fusionado: la Fase 3 debe adaptar los contratos de tipos.

## Límites actuales

- El texto solo está en memoria hasta la Fase 3. La interfaz lo avisa y el navegador pide confirmación al cerrar.
- Las imágenes pegadas se guardan en el dispositivo, pero el documento que las usa todavía no.
- El control real con lectores de pantalla no se ha verificado: solo axe y pruebas de teclado.
