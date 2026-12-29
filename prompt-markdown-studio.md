<contexto>
Construye **Markdown Studio**, una PWA de edición Markdown con licencia MIT, sin backend, para personas que escriben notas y documentación en móvil, tablet y escritorio. Los documentos viven en el dispositivo, así que perder texto es el peor fallo posible.

Prioridades cuando dos requisitos compitan:
1. No perder ni corromper datos.
2. Seguridad del contenido renderizado.
3. Escritura fluida.
4. Accesibilidad.
5. Resto de funciones y estética.

Todas las funciones deben ser reales y operativas. No entregues maquetas, datos simulados ni botones sin efecto.
</contexto>

<stack>
TypeScript 6.0 (`strict`, `noUncheckedIndexedAccess`), React 19.3, Vite 8.4, Node.js 26 (24 si el hosting no admite 26), CodeMirror 6, `markdown-it`, DOMPurify, `idb`, `vite-plugin-pwa` con Workbox, `lucide-react`, `simple-icons`, Vitest, `jest-axe` y Playwright.

Versiones consultadas el 28 de diciembre de 2026. Antes de instalar, verifica en el registro la última versión estable y compatible de cada dependencia, respeta las `peerDependencies`, fíjala en el lockfile y anota en el ADR cualquier diferencia.
- No pases a TypeScript 7 mientras `typescript-eslint` no lo admita.
- `vite-plugin-pwa` está en mantenimiento: úsalo si es compatible con Vite 8 y aísla su integración para poder sustituirlo.
</stack>

<diseno>
Interfaz mobile-first, minimalista, con jerarquía clara, transiciones discretas y sin scroll horizontal de página.

**Escritorio (modo Dividido)**
- Tres columnas: sidebar (~18 %), editor (~42 %) y vista previa (~40 %), separadas por bordes finos.
- Header: logo `M` en cuadrado azul con nombre y subtítulo; control segmentado centrado `Editor | Vista previa | Dividido`; a la derecha, tema del documento (`Things` por defecto), tema de la app (`Claro | Oscuro | Sistema`), `Exportar`, `Ajustes` y botón para ocultar el sidebar. Trunca con elipsis en anchos intermedios.
- Barra de herramientas compacta bajo el header, solo con iconos.
- Editor con números de línea y tipografía monoespaciada. Vista previa con márgenes amplios y `H2` con barra lateral azul.
- Barra inferior: palabras, caracteres, tiempo de lectura y atajos `Ctrl+P`, `Ctrl+K`, `Ctrl+Shift+F`.

**Sidebar, de arriba abajo**
- Botón principal `Nuevo` a todo el ancho.
- Lista de documentos con icono, nombre y estrella de favorito; debajo, chips de etiquetas.
- Temas del documento en miniaturas de 3 columnas, con check `#3b82f6` en el activo, y `Personalizar tema`.
- Accesos: `Ajustes y sincronización`, `Backup de bóveda`, `Diagnóstico`, `Accesibilidad`, `Acerca de`; estado de Drive.
- Pie: indicador verde y "Guardado automáticamente / Hace X min" (`aria-live="polite"`).

**Color**
- Claro: superficies blancas y gris muy claro, acento azul.
- Oscuro: fondos azul grisáceo profundo (cercanos a `#1b2432`), no negro puro.

**Tablet y móvil**
- Una sola columna con header compacto; sidebar como overlay desde un botón de menú.
- Alternancia entre editor y vista previa. En móvil se oculta el panel de índice.
- Objetivos táctiles de 36 px como mínimo y 44 px en botones solo con icono.

**Iconos**
No uses emojis en código, interfaz, tests ni documentación.
- UI: `lucide-react` con imports nombrados, `strokeWidth={1.75}` y `currentColor`. Marcas: `simple-icons`.
- Tamaños: 14 px en chips, 16 px en botones, 18 px en header y 20 px en modales.
- Iconos decorativos con `aria-hidden="true"`; botones solo con icono con `aria-label`.
</diseno>

<requisitos>

## Editor
- Resaltado GFM, números de línea, folding, autocompletado, cierre de paréntesis, listas continuadas, indentación, deshacer/rehacer y buscar/reemplazar.
- Toolbar: `H1`-`H6`, negrita, cursiva, tachado, listas ordenadas, desordenadas y de tareas, enlace, imagen, cita, código, tabla, separador, deshacer y rehacer.
- Modos `Focus` (atenúa los bloques sin cursor) y `Typewriter` (centra la línea activa), respetando `prefers-reduced-motion`.
- Slash commands (`/`): tabla, callouts, código, tareas, separador, plantillas, `mermaid` y `math`.
- Smart Paste: URL sobre una selección crea un enlace; HTML se convierte en Markdown sanitizado; una imagen se guarda en `assets` con límite de tamaño.
- WikiLinks `[[Documento]]` con autocompletado, navegación y panel de Backlinks.
- Frontmatter YAML en panel colapsable, editable en formulario o en crudo, sin afectar al render ni al índice.

## Vista previa
- Renderizado en Web Worker con token incremental para descartar respuestas obsoletas.
- GFM, tareas, footnotes con retorno, callouts (`NOTE`, `TIP`, `IMPORTANT`, `WARNING`, `CAUTION`), tablas y citas.
- Checkboxes sincronizados con el editor.
- Resaltado de código por lenguaje bajo demanda, con botón `Copiar` que cambia a `Copiado`.
- Copia de ancla en `H2` y fallback visual para imágenes rotas.
- KaTeX y Mermaid se cargan solo si el documento los usa.
- Sincronización de scroll por `data-line`, con interpolación y supresión durante el scroll programático.

## Documentos
- Modelo: `id`, `nombre`, `contenido`, `temaId`, `carpeta`, `etiquetas[]`, `favorito`, `enPapelera`, `deletedAt?`, `baseRevision?`, `baseHash?`, `contentHash`, `frontmatter?`, `creado`, `modificado`.
- Menú por documento: renombrar, duplicar, mover, etiquetas, favorito, historial, enviar a la papelera, restaurar y borrar.
- Carpetas con contador, nube de etiquetas, `Todos`, `Favoritos` y limpiar filtros. Lista virtualizada con más de 100 documentos.
- Papelera con contador. `Borrar` y `Vaciar papelera` son definitivos, piden confirmación con `alertdialog` y siguen las reglas de "Borrado definitivo". La papelera nunca se vacía sola.
- Plantillas al crear: en blanco, guía de sintaxis soportada, artículo de blog para Astro y README.
- Importar `.md` (archivos o carpetas, por selector o arrastre) sin sobrescribir: ante nombres repetidos, añade un sufijo.
- En navegadores compatibles, la PWA instalada se registra para "Abrir con" `.md` (`file_handlers`). En los demás se usa Importar.
- Documento de bienvenida interactivo en el primer uso.
- Interfaz en `es` y `en` con diccionarios tipados.

## Borrado definitivo
Enviar a la papelera es un cambio normal del documento (`enPapelera`, `deletedAt`) y se puede deshacer. El borrado definitivo elimina el documento, así que su marca se guarda fuera de él, en una lápida.

**Lápida**
- Contiene `docId`, `revision` y `hash` (la `baseRevision` y el `baseHash` del documento al borrarlo, o 0 y vacío si nunca se sincronizó) y `purgedAt`. No guarda nombre ni contenido. `purgedAt` es informativo: ninguna decisión depende del reloj de un dispositivo.
- No caduca, no se modifica y no se elimina, para que valga con dispositivos que lleven cualquier tiempo sin conexión. Un mismo `docId` puede tener varias.
- Un `docId` con lápida no se reutiliza: si se conserva su contenido, pasa a un documento con `id` nuevo.
- Una lápida cubre una versión sincronizada si la revisión de esa versión es menor que la suya, o si es igual y coincide el hash de su contenido.

**Al borrar**
- Una sola transacción de IndexedDB crea la lápida y elimina el documento y sus snapshots. Funciona sin conexión y aunque Drive no esté activado.
- Un guardado pendiente o de otra pestaña no puede recrear el documento: si contiene texto que no estaba guardado al borrar, se trata como un cambio sin sincronizar.

**Cuando un dispositivo conoce una lápida ajena**
- Si no tiene el documento, solo guarda la lápida.
- Si lo tiene sin cambios pendientes y la lápida cubre su versión, lo elimina junto con sus snapshots, sin crear otro, y muestra un aviso no intrusivo.
- En cualquier otro caso hay un conflicto y no se elimina nada. Ocurre si tiene texto o nombre sin sincronizar, si se restauró de la papelera sin sincronizar, si no tiene `baseRevision` o si su versión no está cubierta. Los cambios pendientes solo de favorito, etiquetas, carpeta, tema o envío a la papelera no impiden el borrado.

**Conflicto de borrado**
- El documento sigue disponible y editable en el dispositivo, pero no se sube hasta que la persona elija. El resto de documentos se sigue sincronizando.
- `Conservar`: pasa a un documento con `id` nuevo, sin `baseRevision`, con sus snapshots, fuera de la papelera, y se sincroniza como documento nuevo. Si el contenido local y el de Drive difieren, crea un documento con cada uno.
- `Aceptar el borrado`: pide confirmación y lo elimina.
- Las dos opciones crean, en la misma transacción, las lápidas necesarias para cubrir la versión local y la de Drive que se mostraron. Así la pregunta no se repite; si Drive recibe después otra edición, no queda cubierta y vuelve a haber conflicto.
- Si dos dispositivos eligen `Conservar`, quedan dos documentos: se prefiere un duplicado a perder texto.

## Búsqueda y navegación
- `Ctrl+K`: paleta de comandos. `Ctrl+P`: apertura rápida. `Ctrl+O`: índice del documento, ignorando bloques de código.
- `Ctrl+Shift+F`: búsqueda global en nombre, contenido y etiquetas, con favoritos, regex, fragmentos de ±30 caracteres y reemplazo en lote con vista previa. Crea un snapshot antes de reemplazar.
- `Ctrl+F` busca en el documento, `Ctrl+S` guarda ya, `Ctrl+E` alterna editor y vista previa, `Ctrl+1/2/3` cambia de vista, `Ctrl+Z` y `Ctrl+Shift+Z` deshacen y rehacen.
- En macOS, `Cmd` sustituye a `Ctrl`. Si el navegador reserva un atajo, la acción sigue disponible en la paleta.
- `Tab` y `Shift+Tab` indentan; `Esc` seguido de `Tab` sale del editor.

## Persistencia y protección de datos
- IndexedDB con migraciones, `schemaVersion` 1 y almacenes `docs`, `themes`, `assets`, `snapshots`, `tombstones` y `meta`.
- Autoguardado con debounce de 700 ms y guardado adicional en `visibilitychange` y `pagehide`.
- Ante `QuotaExceededError`, pasa a solo lectura y ofrece descargar el texto no guardado.
- Coordinación entre pestañas con `BroadcastChannel` y Web Locks.
- Snapshots manuales y automáticos (antes de sincronizar o de cambios grandes), con retención por número y antigüedad, diff por líneas y restauración.
- Solicita `navigator.storage.persist()` y muestra el resultado en `Diagnóstico`.
- Backup de bóveda: exporta e importa documentos, temas, assets y configuración, con SHA-256 y reporte de conflictos.
- El backup incluye las lápidas. Importarlo nunca elimina documentos: se descartan las lápidas del backup cuyo documento exista en el dispositivo. Los documentos se importan sin `baseRevision` ni `baseHash`, y los que tengan lápida en el dispositivo se recuperan con `id` nuevo y figuran en el reporte.

## Recordatorio de backup
- Activado, con un intervalo de 1 día por defecto.
- En `Ajustes` se puede elegir de 1 a 30 días o desactivarlo.
- Aparece cuando existe un cambio con esa antigüedad que no se ha respaldado ni sincronizado. Un borrado definitivo no cuenta como cambio pendiente.
- Las imágenes y los temas no se sincronizan con Drive: solo un backup de bóveda los marca como respaldados.
- Es un aviso no intrusivo, con las acciones `Respaldar ahora` y `Posponer 1 día`.

## Temas
- Tema del documento: 9 presets (Minimal, GitHub, Academic, Notion, Things, Typewriter, Flexoki, Nord, Dark) más temas propios.
- Editor de temas con vista previa en vivo: colores de fondo, texto, encabezados, enlaces y acento; tipografías, tamaño, interlineado, ancho máximo, código, citas y tablas. Permite crear, editar, duplicar y eliminar.
- Formato JSON: `{ "version": "1.0", "type": "markdown-studio-theme", "checksum": "sha256:...", "theme": {} }`, con `checksum` opcional. Valida tamaño (64 KB como máximo), esquema, tipos, fuentes y colores (`hex`, `rgb`, `hsl`).
- El tema de la app es independiente del tema del documento.

## Exportación
Nombre de archivo editable y sanitizado. Las operaciones largas muestran progreso y se pueden cancelar.
- `.md`: el Markdown original.
- `.html`: semántico, autocontenido, con CSS incrustado, sanitizado y con CSP.
- `.pdf`: mediante la impresión del navegador ("Guardar como PDF"), para conservar texto seleccionable y enlaces. Estilos `@media print` en A4, márgenes de 15 mm y `break-inside: avoid`. Cabecera y "Página X de Y" donde el navegador lo admita.

## Sincronización con Google Drive (opcional para el usuario)
- OAuth con Google Identity Services, cargado solo al usarlo, scope `drive.file`, token en `sessionStorage`, comprobación de validez y revocación.
- Ajustes: activar, guía de 5 pasos colapsable, `clientId`, `folderName` (`markdown-studio`), `autoSync` cada 5 min, conectar, sincronizar, guardar, desconectar, estado `aria-live`, `lastSyncAt` y nota de privacidad.
- Sincronización bidireccional de documentos como `<docId>.md`, con metadatos en `description`, incluidas las marcas de papelera (`enPapelera`, `deletedAt`), con backoff y `AbortController`.
- Cada subida incrementa en 1 el entero `revision` de esos metadatos. `baseRevision` y `baseHash` son la `revision` y el `contentHash` de la última versión que el dispositivo sincronizó en la carpeta actual, y se borran al cambiar de cuenta o de carpeta.
- Cada lápida se sube como un archivo propio y vacío, `<docId>.deleted`, con sus datos en `description`. Los duplicados son inofensivos.
- Orden de cada sincronización:
  1. Obtener la lista completa de lápidas y documentos. Si falla o queda incompleta, no se sube ni se elimina nada.
  2. Unir las lápidas remotas y locales, y aplicar las reglas de "Borrado definitivo".
  3. Publicar las lápidas que falten en Drive. Las creadas al `Conservar` esperan a que se hayan subido los documentos nuevos.
  4. Con la lápida ya publicada, mover a la papelera de Drive cada `<docId>.md` que cubra. Si no lo cubre, otro dispositivo lo editó después: no se descarga ni se mueve, y se muestra el conflicto de borrado aunque no haya copia local.
  5. Sincronizar el resto.
- Si otro dispositivo ya resolvió un conflicto de borrado y aquí no hay copia local, el conflicto se retira.
- Que falte un `<docId>.md` en Drive, o esté en su papelera, nunca significa que se haya borrado. Antes de volver a subirlo se releen las lápidas; sin lápida, se sube de nuevo.
- Conflictos entre dos versiones de un documento sin lápida: conservar local, remoto o duplicar. Si un documento sin `baseRevision` ya existe en Drive con el mismo contenido, se vincula sin preguntar; si difiere, es un conflicto.
- Límites que la interfaz debe explicar: `drive.file` no ve archivos añadidos a mano a la carpeta, y al caducar el token (~1 h) `autoSync` se pausa hasta reconectar. Un borrado definitivo llega a cada dispositivo cuando vuelve a sincronizar; hasta entonces conserva su copia. Drive guarda el archivo borrado 30 días en su papelera: para recuperarlo hay que restaurarlo en Drive, descargarlo e importarlo.
</requisitos>

<restricciones>

## Seguridad
- `src/renderer/SafeHtml.tsx` es el único lugar con `dangerouslySetInnerHTML`.
- Para el contenido del usuario: prohíbe `script`, `iframe`, `object`, `embed`, `style`, `form`, manejadores `on*` y el atributo `style`. Usa `ALLOW_DATA_ATTR: false` y permite expresamente `data-line`.
- Alineación de tablas: `markdown-it` la emite como `style="text-align:..."` en `th` y `td`, y el saneado la eliminaría. Conviértela en clases antes de generar el HTML, con una regla de `markdown-it` sobre los tokens `th_open` y `td_open`:
  - Solo los valores exactos `left`, `center` y `right` pasan a `md-align-left`, `md-align-center` y `md-align-right`. Elimina siempre el `style` de esos tokens; una columna sin marcar no lleva clase.
  - No conviertas el `style` del HTML escrito por el usuario: DOMPurify lo elimina. No añadas `style` a la lista permitida ni uses hooks que lo conserven.
  - Define las tres clases con `text-align` en la hoja de estilos de la vista previa, la impresión y el `.html` exportado, de modo que ningún tema las anule.
  - Ejemplo, que debe cubrir un test tras el saneado:

    ```markdown
    | Izquierda | Centro | Derecha |
    |:----------|:------:|--------:|
    | a         | b      | c       |
    ```

    ```html
    <td class="md-align-left">a</td>
    <td class="md-align-center">b</td>
    <td class="md-align-right">c</td>
    ```
- KaTeX (`trust: false`) y Mermaid (`securityLevel: 'strict'`) necesitan estilos: sanitiza su salida con un perfil propio dentro de `SafeHtml`, sin relajar el del usuario.
- URLs permitidas: `https:`, `http:`, `mailto:` y `data:image/` validado, sin SVG. Enlaces con `rel="noopener noreferrer"` y `referrerpolicy="no-referrer"`.
- CSP compatible con CodeMirror, workers y Google Identity Services, con `worker-src 'self' blob:`, `object-src 'none'` y `form-action 'none'`.
- Logs locales en ring buffer, sin contenido, datos personales ni tokens, con métricas (render, guardado, fallos de red) y diagnóstico exportable.

## Resiliencia y PWA
- Error Boundaries independientes para editor, vista previa y modales: un fallo en uno no debe perder texto ni bloquear el resto.
- Manifest `standalone` (`#1d6fe2`, `#1b2432`) con iconos SVG y PNG de 192 y 512 px.
- Workbox con `registerType: 'prompt'`, aviso "Nueva versión disponible: Actualizar", `clientsClaim`, `cleanupOutdatedCaches` y funcionamiento offline. No caches el script ni las respuestas de Google.

## Accesibilidad (WCAG 2.2 AA)
- Todo operable con teclado, `:focus-visible` azul de 2 px, skip-link y HTML semántico.
- Contraste mínimo de 4.5:1 en texto y 7:1 en el sidebar.
- No transmitas información solo con color.

## Rendimiento
- Bundle inicial: 250 KB gzip como máximo. Total: 900 KB gzip, incluidos los lenguajes de código bajo demanda y sin contar los chunks lazy de KaTeX y Mermaid.
- Lighthouse en móvil y escritorio: Performance 90 o más; Accessibility, Best Practices y SEO en 100.
- LCP: 2.5 s en móvil y 1.2 s en escritorio. TBT: 200 ms. CLS: 0.1.
- Pulsación: p95 inferior a 50 ms con un documento de 100 KB y CPU ralentizada 4x.
- Separa en chunks React, CodeMirror, resaltado, Markdown, DOMPurify e iconos con `build.rolldownOptions.output.codeSplitting`, no con `manualChunks`.

Si tras medir en la Fase 1 algún presupuesto resulta inviable, muestra las cifras y propón un ajuste. No recortes funciones ni relajes la verificación para que pase.
</restricciones>

<fases>
1. Base: herramientas, CI, shell responsive, temas de app, i18n, iconos y Error Boundaries. Mide el bundle con CodeMirror incluido.
2. Editor y vista previa.
3. Documentos, persistencia, importación, búsqueda, snapshots, backup y recordatorio.
4. Temas y exportación.
5. PWA, "Abrir con", offline y rendimiento.
6. Paleta, apertura rápida, índice, WikiLinks, frontmatter y Google Drive.
7. Verificación final y `README.md`.
</fases>

<forma_de_trabajo>
- Antes de programar, escribe un ADR breve, el árbol de archivos y los contratos de tipos. Después continúa sin esperar aprobación.
- Cada fase incluye sus tests y su revisión de accesibilidad. Ciérrala solo cuando pasen `tsc --noEmit`, lint, tests y build.
- CI: además, `npm audit --omit=dev`, `scripts/check-bundle-size.mjs`, comprobación de emojis y `lhci`.
- Haz un commit por fase y mantén `PROGRESO.md` con lo hecho, lo pendiente y las decisiones, para poder retomar el trabajo.
- Al cerrar cada fase, informa de archivos tocados, comandos ejecutados con su resultado y riesgos.
- Decide por tu cuenta lo reversible y anótalo. Pregunta solo ante decisiones destructivas o que cambien el alcance.
- Si algo no se puede verificar en tu entorno (por ejemplo, OAuth sin `clientId`), decláralo como no verificado.
</forma_de_trabajo>

<criterios_de_aceptacion>
- Todos los requisitos funcionan en móvil, tablet y escritorio, también sin conexión salvo Drive.
- Vitest cubre GFM, XSS y URLs, SHA-256, frontmatter, WikiLinks, regex, snapshots, concurrencia, marcas de papelera, lápidas, documentos de más de 100 KB, índice, estadísticas, tareas, importación y recordatorio de backup.
- Los tests de borrado definitivo simulan dos o más dispositivos y cubren: uno sin cambios que vuelve tras un año sin conexión, uno con cambios sin sincronizar, uno que subió una edición antes de conocer la lápida, borrado sin conexión, borrado con ediciones sin subir, interrupción entre publicar la lápida y retirar el archivo, lista remota incompleta, archivo ausente sin lápida, guardado desde otra pestaña y restauración de un backup anterior al borrado.
- Playwright cubre teclado, skip-link, movimiento reducido, offline y contraste.
- Se entregan código fuente completo, `README.md` y `lighthouserc.json` con los umbrales indicados.
</criterios_de_aceptacion>
