# Progreso

## Fase 1: base (completa)

- Herramientas: Vite, TypeScript estricto, ESLint, Vitest y Playwright.
- CI: tipos, lint, tests, build, `npm audit`, tamaño del bundle, emojis, Playwright y Lighthouse.
- Interfaz adaptable de 320 px a escritorio, temas claro, oscuro y sistema, `es` y `en`, iconos y Error Boundaries.
- Contratos de tipos y [ADR 0001](docs/adr/0001-base.md), con las cifras del bundle.

## Pendiente

- Fase 2: editor y vista previa.
- Fase 3: documentos, persistencia, importación, búsqueda, snapshots, backup y recordatorio.
- Fase 4: temas y exportación.
- Fase 5: PWA, "Abrir con", offline y rendimiento.
- Fase 6: paleta, apertura rápida, índice, WikiLinks, frontmatter y Google Drive.
- Fase 7: verificación final y `README.md`.

## Decisiones abiertas

- Excluir del límite total de 400 KB las gramáticas de lenguajes cargadas bajo demanda (ADR 0001).
- Adaptar los contratos si se fusiona la propuesta de borrado definitivo (PR 3).

## Límites actuales

- El texto solo está en memoria hasta la Fase 3. La interfaz lo avisa y el navegador pide confirmación al cerrar.
- El control real con lectores de pantalla no se ha verificado: solo axe y pruebas de teclado.
