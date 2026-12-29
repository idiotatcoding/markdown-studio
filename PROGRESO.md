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

## Fase 3: documentos y persistencia (completa)

- Autoguardado en IndexedDB, también al cerrar, con solo lectura si se agota el espacio y coordinación entre pestañas.
- Lista de documentos con carpetas, etiquetas, favoritos, papelera, plantillas e importación de `.md`.
- Borrado definitivo con lápidas y conflicto de borrado entre pestañas.
- Historial de versiones con diferencias, búsqueda global con reemplazo, backup de bóveda, recordatorio y diagnóstico.
- [ADR 0003](docs/adr/0003-documentos-y-persistencia.md), con las cifras de tamaño y rendimiento.

## Fase 4: temas y exportación (completa)

- Nueve temas del documento, independientes del tema de la aplicación, con miniaturas y selector en la cabecera.
- Editor de temas propios con vista previa en vivo, aviso de contraste, importación y exportación en JSON.
- Exportación a `.md`, `.html` autocontenido y PDF, con progreso y cancelación.
- El backup importa los temas propios.
- [ADR 0004](docs/adr/0004-temas-y-exportacion.md), con las cifras de tamaño y rendimiento.

## Fase 5: instalación, uso sin conexión y rendimiento (completa, salvo la latencia)

- Aplicación instalable que funciona entera sin conexión, con aviso de versión nueva que guarda antes de actualizar.
- "Abrir con" para archivos `.md` en los navegadores compatibles.
- Registro de tiempos y fallos en `Diagnóstico`, con archivo descargable sin contenido.
- En vista dividida, la pulsación con 100 KB y CPU 4x baja de 81-92 a 35-38 ms (p95); en la vista Editor apenas cambia. No cumple los 16 ms.
- [ADR 0005](docs/adr/0005-pwa-y-rendimiento.md), con las cifras y una propuesta de ajuste.

## Pendiente

- Fase 6: paleta, apertura rápida, índice, WikiLinks, frontmatter y Google Drive, con las reglas de lápidas ajenas.
- Fase 7: verificación final y `README.md`.

## Decisiones abiertas

- Objetivo de latencia al escribir: los 16 ms no parecen alcanzables con CodeMirror. El ADR 0005 propone 50 ms.

## Límites actuales

- El backup no incluye el historial de versiones y no va cifrado.
- Sin conexión no se ven las imágenes de internet. La instalación y "Abrir con" no se han probado desde un sistema operativo real.
- El agotamiento de la cuota se ha probado simulando el error, no llenando un dispositivo.
- El control real con lectores de pantalla no se ha verificado: solo axe y pruebas de teclado. Tampoco Firefox ni Safari.
- La impresión a PDF solo se ha probado en Chromium de escritorio, no en móviles reales.
