# ADR 0002: editor y vista previa

- Estado: aceptado
- Fecha: 2026-12-29
- Alcance: Fase 2 de la [especificación original](https://github.com/idiotatcoding/markdown-studio/blob/v1.0.0/prompt-markdown-studio.md)

## Decisiones

1. **La vista previa se divide en bloques.** El worker devuelve el HTML de cada bloque de primer nivel con su línea. Solo se sanean y se montan los que cambian, así que las imágenes, los diagramas y las selecciones de los demás no se pierden al escribir. Los `data-line` interiores son relativos al bloque: insertar una línea arriba no cambia el HTML de lo que hay debajo. Un HTML que abarca varios bloques, como `<details>`, no se parte.
2. **Una petición en vuelo como máximo.** Mientras el worker trabaja solo se conserva el texto más reciente, y se descartan las respuestas con otro token. Si no responde en 10 s, se cierra y se ofrece reintentar.
3. **El saneado usa una lista de permitidos**, más estricta que las prohibiciones de la especificación. Además:
   - Solo pasan las clases del renderizador (`md-*`, `language-*`), para que un documento no pueda imitar la interfaz.
   - Los `id` llevan el prefijo `user-content-`.
   - Las URL relativas se eliminan: apuntarían a la propia aplicación.
4. **El código se resalta en el hilo principal** con las gramáticas de CodeMirror. Un worker se compila aparte y duplicaría los lenguajes, unos 570 KB. El trabajo se reparte entre fotogramas y crea nodos de texto, nunca HTML.
5. **Las imágenes pegadas van a IndexedDB** y se escriben como `![nombre](asset:<id>)`. El límite es de 5 MB por imagen y no se admite SVG. Esta fase solo crea el almacén `assets`.
6. **Las plantillas del comando `/`** (guía, artículo para Astro y README) son las que la Fase 3 ofrecerá al crear un documento.
7. **El frontmatter no se muestra** en la vista previa. Hacía falta para la plantilla de Astro; su panel sigue en la Fase 6.
8. **`Tab` cambia la sangría**, con cuatro espacios para que también se aniden las listas numeradas. `Escape` y después `Tab` sale del editor. Se explica en Accesibilidad y en la descripción del editor.
9. **El modo Focus atenúa con color**, no con opacidad, para mantener el contraste de 4,5:1.
10. **`Ctrl+E` y `Ctrl+1/2/3` quedan para la Fase 6**, con el resto de atajos y la paleta que los hace accesibles cuando el navegador los reserva.

11. **El editor se crea antes del primer pintado** y la barra de herramientas ocupa su sitio desde el principio. Si no, aparecían un fotograma después y desplazaban la página.

## Dependencias nuevas

- **`turndown` 7** convierte a Markdown el HTML pegado. No estaba en la especificación. Se descarga al pegar.
- **Mermaid 13.0.0**, publicada el 2026-12-16. Genera el SVG sin `<style>` ni `foreignObject`, lo que permite prohibirlos en el saneado.
- **Sin el paquete `codemirror`**: `src/editor/setup.ts` monta las mismas extensiones que `basicSetup`, sin el linter, que no se usa.
- **Sin `@types/markdown-it-footnote`**: depende de los tipos de `markdown-it` 14. Hay una declaración propia.

## Presupuesto

| Medida | Límite | Fase 1 | Fase 2 |
| --- | --- | --- | --- |
| Inicial | 250 KB | 222,4 KB | 228,5 KB |
| Total | 900 KB | 287,1 KB | 777,2 KB |

La vista previa, DOMPurify, los lenguajes, `idb`, `turndown` y las plantillas se descargan bajo demanda. `check-bundle-size.mjs` excluye también `@mermaid-js`, donde Mermaid 13 tiene su código.

## Rendimiento: objetivo pendiente

Documento de 100 KB, CPU ralentizada 4x, Chromium en el contenedor de desarrollo, 80 pulsaciones. Tiempo de proceso de cada pulsación:

| Vista | Fase 1, p95 | Fase 2, p95 | Objetivo |
| --- | --- | --- | --- |
| Editor | 34 ms | 37 ms | 16 ms |
| Dividido | 32 ms | 40 ms | 16 ms |

El objetivo tampoco se cumplía en la Fase 1. La mitad del tiempo es el análisis incremental que CodeMirror hace en cada cambio. Es trabajo de la Fase 5, que incluye el rendimiento. En vista dividida, la espera hasta atender la tecla baja de 86 a 34 ms (p95) porque el documento ya no se vuelve a dibujar entero.

## Para la Fase 3

- Añadir los demás almacenes con una migración de la base de datos, que ahora está en la versión 1.
- Borrar las imágenes sin uso. Hasta que haya documentos guardados, las pegadas se quedan en el dispositivo aunque se cierre la pestaña.
