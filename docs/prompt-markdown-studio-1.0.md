<contexto>
Construye desde cero **Markdown Studio 1.0**: una PWA de edición Markdown, gratuita, con licencia MIT y sin backend. La usarán alumnos y profesorado para tomar apuntes, escribir trabajos, presentarlos en clase y repartir ejercicios, en ordenador, tablet y móvil. Debe sentirse como una aplicación comercial bien acabada.

Este documento es la especificación completa. No hay código, documentación ni versiones anteriores que consultar: todo lo que se nombra aquí lo creas tú.

Quien la usa puede no saber Markdown, trabajar en un ordenador compartido, tener mala conexión o depender de un lector de pantalla. Los documentos viven solo en su navegador: no hay servidor desde el que recuperarlos, así que perder texto es el peor fallo posible.

Prioridades cuando dos requisitos compitan:
1. No perder ni corromper datos.
2. Seguridad del contenido renderizado.
3. Escritura fluida.
4. Accesibilidad.
5. Resto de funciones y estética.

Todas las funciones deben ser reales y operativas, sin maquetas, datos simulados ni botones sin efecto. Un control aparece cuando ya funciona.
</contexto>

<forma_de_trabajo>
**Autonomía**
- Empieza en un repositorio vacío y créalo todo. Si algo no está definido, decide según las prioridades y anótalo.
- Decide por tu cuenta lo reversible, anótalo y sigue sin esperar aprobación. Pregunta antes de algo destructivo, de cambiar el alcance o de publicar en un servicio externo.
- La tarea es larga y puede ocupar varias ventanas de contexto. No la recortes ni la des por terminada por falta de espacio: guarda el estado en `PROGRESO.md` y en git, y continúa. Si retomas tu propio trabajo tras un corte, lee esos dos registros, ejecuta las pruebas y sigue donde lo dejaste.

**Fases**
- Antes de programar, escribe un ADR breve, el árbol de archivos y los contratos de tipos.
- Avanza fase a fase, con sus pruebas y su revisión de accesibilidad. Una fase se cierra cuando pasan tipos, lint, pruebas unitarias, build, tamaño y las pruebas de navegador afectadas.
- Mira la interfaz con capturas en escritorio, tablet y móvil, en claro y en oscuro, antes de darla por buena. Una prueba en verde no dice si algo se ve bien.
- Haz al menos un commit por fase. Anota en `docs/adr/` por qué se decidió cada cosa, qué se descartó y qué se midió. Mantén `PROGRESO.md` con lo hecho, lo pendiente y los límites.

**Código**
- Implementa la solución general. Las pruebas comprueban el comportamiento, no lo definen: si una falla, busca la causa. No la borres, la saltes ni la ajustes para que pase. Si la prueba o el requisito están mal, dilo.
- Usa la solución más simple que cumpla el requisito. No añadas abstracciones, opciones ni dependencias que nadie ha pedido.
- Comentarios, documentación y commits en español claro. Los comentarios explican el motivo, no lo que ya dice el código.
- No uses emojis en código, interfaz, pruebas ni documentación, y compruébalo con un script.

**Honestidad**
- Informa de lo que has ejecutado y de su resultado real. Declara «sin verificar» lo que no puedas probar aquí: Google Drive con una cuenta real, móviles físicos, Safari real, otros lectores de pantalla, la instalación desde el sistema operativo o el escaneo de un QR con un móvil.
</forma_de_trabajo>

<stack>
TypeScript 6 (`strict`, `noUncheckedIndexedAccess`), React 19, Vite 8, CodeMirror 6, `markdown-it` con `markdown-it-footnote`, DOMPurify, KaTeX, Mermaid, `idb`, `js-yaml` (solo para leer), `turndown` (HTML pegado), `uqr` (código QR), `lucide-react`, `simple-icons`, fuentes de `@fontsource`, `vite-plugin-pwa` con Workbox, Vitest, Testing Library, `fake-indexeddb`, `jest-axe`, Playwright con `@axe-core/playwright` y Lighthouse CI.

- Son versiones mayores compatibles entre sí en diciembre de 2026. Consulta en el registro la última versión estable y compatible de cada una, respeta las `peerDependencies` y fíjala en el lockfile.
- No pases a TypeScript 7 mientras `typescript-eslint` no lo admita.
- Node.js 26 en CI y 24 como mínimo.
- Aísla `vite-plugin-pwa` en un solo archivo para poder sustituirlo.
- El `.zip` se lee y se escribe con código propio sobre `CompressionStream`, sin dependencia.
</stack>

<diseno>
Interfaz mobile-first y minimalista, con jerarquía clara, transiciones discretas y sin scroll horizontal de página. El documento es el protagonista: la aplicación es neutra, con acento azul, y el carácter lo pone el tema del documento.

**Escritorio, desde 1024 px, en vista dividida**
- Tres columnas separadas por bordes finos: barra lateral (~18 %), editor y vista previa. La división se arrastra o se mueve con las flechas, entre el 20 y el 80 %, y el doble clic la devuelve a su sitio.
- Cabecera: logo `M` en un cuadrado azul; nombre y carpeta del documento abierto, que es el `h1` y al pulsarlo permite renombrar; control `Editor | Vista previa | Dividido`; tema del documento; tema de la aplicación (`Claro | Oscuro | Sistema`); `Presentar`; `Exportar`; `Ajustes`, y ocultar la barra lateral.
- Barra de formato compacta, solo con iconos. Los seis títulos van en un menú y las dos formas de insertar una imagen en otro. Delante, lo que más se usa.
- Barra inferior: palabras, caracteres, minutos de lectura, accesos a `Ctrl+P`, `Ctrl+K` y `Ctrl+Shift+F`, y el botón `Índice y enlaces`.
- Panel derecho opcional, cerrado al empezar, con el índice y los enlaces entrantes o con la chuleta.

**Barra lateral, de arriba abajo**
- `Nuevo` a todo el ancho, con un menú de más opciones al lado (importar, orden y vista de carpetas).
- Filtro (`Todos`, `Favoritos`, `Papelera`, carpetas) y búsqueda global.
- Documentos en un árbol de carpetas con contador. La lista se queda con el espacio disponible: con 41 documentos y 12 etiquetas en 1440 x 900 debe tener unos 400 px de alto.
- `Tema: <nombre>`, plegado, con miniaturas que son el tema real en pequeño.
- `Ajustes y sincronización` y `Backup de bóveda`. `Diagnóstico`, `Accesibilidad` y `Acerca de` van dentro de Ajustes.
- Pie con el estado real del guardado: «Guardado automáticamente», «Ahora mismo». Nunca dice que algo está guardado si no lo está.

**Tablet y móvil**
- Una columna con cabecera compacta, barra lateral superpuesta y alternancia entre editor y vista previa. El índice y la chuleta son ventanas.
- En un móvil, la barra de formato está siempre abajo, sobre el teclado, ajustada con `visualViewport`.
- Objetivos táctiles de 36 px como mínimo y 44 px en botones solo con icono.

**Color e iconos**
- Claro: superficies blancas y gris muy claro. Oscuro: azul grisáceo profundo (cercano a `#1b2432`), no negro puro.
- `lucide-react` con imports nombrados, `strokeWidth={1.75}` y `currentColor`. `simple-icons` solo para marcas.

**Textos**
- Dicen qué pasa y qué hacer, con palabras corrientes y sin culpar a nadie. «No se ha podido guardar la copia. Comprueba que queda espacio y vuelve a intentarlo», no «Error 0x3».
- Interfaz en español e inglés con diccionarios tipados. El idioma que no se usa se descarga al elegirlo.
</diseno>

<requisitos>

## Editor
- Resaltado GFM, plegado, autocompletado, cierre de paréntesis, listas que continúan, sangría, deshacer y rehacer, y buscar y reemplazar.
- Se escribe con la letra, el papel y la tinta del tema del documento, sin números de línea. Las marcas de Markdown van en gris, y el código y las tablas con letra de ancho fijo.
- Barra: títulos, negrita, cursiva, listas con viñetas, de tareas y numeradas, enlace, imagen, tachado, cita, código, tabla, separador, deshacer, rehacer, ver el formato al escribir, `Focus`, `Typewriter` y chuleta.
- `Focus` atenúa los bloques sin cursor con color, no con opacidad, para mantener el contraste. `Typewriter` centra la línea activa. Los dos respetan `prefers-reduced-motion`.
- `/` al principio de una línea inserta tabla, código, tareas, separador, imagen, los cinco avisos, fórmula, diagrama y plantillas.
- **Ver el formato al escribir**, desactivado al empezar: el documento sigue siendo Markdown y solo cambia cómo se dibuja, con decoraciones de CodeMirror. Las marcas aparecen donde está el cursor. Tablas, fórmulas y diagramas se dibujan enteros y pasan a texto al entrar en ellos.
- **Tablas por celdas**: `Tab` pasa a la siguiente y `Entrar` a la de debajo; después de la última se añade una fila, y `Entrar` en una fila vacía sale de la tabla. Hay botones para filas y columnas.
- **Pegado inteligente**: una URL sobre una selección crea un enlace, el HTML se convierte en Markdown y una imagen se guarda en el dispositivo. Las imágenes también se sueltan o se eligen de un archivo, hasta 5 MB y sin SVG, y se escriben como `![nombre](asset:<id>)`.
- **Chuleta de Markdown**: enseña la sintaxis y al pulsar un ejemplo lo escribe en el cursor, con lo que hay que cambiar seleccionado.
- Corrector del navegador activado, salvo en código, direcciones y etiquetas HTML. En iOS solo la autocorrección y las mayúsculas, porque `spellcheck` activa comillas y guiones tipográficos que estropean el código.
- Propiedades YAML en un panel plegable, con formulario o en crudo. El texto es la única fuente. El formulario cambia solo la propiedad tocada y conserva los comentarios y el formato del resto.
- Tamaño del texto como ajuste del dispositivo, que no afecta a lo que se exporta.

## Vista previa
- Se renderiza en un Web Worker, con una petición en vuelo como máximo y descarte de respuestas obsoletas.
- Se divide en bloques de primer nivel. Solo se sanean y montan los que cambian, para no perder imágenes, diagramas ni selecciones al escribir. Los documentos grandes se montan por partes.
- GFM, tareas sincronizadas con el editor, notas al pie con retorno, avisos (`NOTE`, `TIP`, `IMPORTANT`, `WARNING`, `CAUTION`), tablas y citas.
- Código resaltado con las gramáticas de CodeMirror, sin otra biblioteca, y botón `Copiar`.
- Copia de ancla en los `H2`, aviso visual para las imágenes rotas, y KaTeX y Mermaid solo si el documento los usa.
- Scroll sincronizado por `data-line`, con interpolación y supresión durante el scroll programático.

## Documentos
- Modelo: `id`, `nombre`, `contenido`, `temaId`, `carpeta`, `etiquetas[]`, `favorito`, `enPapelera`, `deletedAt?`, `baseRevision?`, `baseHash?`, `baseData?`, `uploading?`, `contentHash`, `creado`, `modificado`. En memoria solo está todo menos el texto.
- Por documento: renombrar, duplicar, mover, etiquetas, favorito, historial, papelera, restaurar y borrar. Selección múltiple para mover y enviar a la papelera; mover varios es una sola transacción.
- Una carpeta es la ruta de sus documentos: se puede renombrar y, si ya existe otra igual, se juntan. No hay carpetas vacías.
- Los nombres no se repiten dentro de una carpeta: se añade un número y se avisa.
- Lista virtualizada con más de 100 documentos. Cambiar carpeta, etiquetas o favorito no altera `modificado`.
- Papelera con contador, en solo lectura. `Borrar` y `Vaciar papelera` son definitivos, piden confirmación con `alertdialog` y siguen las reglas de «Borrado definitivo». Nunca se vacía sola.
- **15 plantillas**, en los dos idiomas: guía de sintaxis, apuntes, trabajo de clase, práctica, presentación, informe, plan de proyecto, plan semanal, acta de reunión, currículum, registro de decisión, informe de error, registro de cambios, README y artículo de blog para Astro. Las fechas son las del dispositivo.
- Importa `.md`, carpetas y `.zip` con imágenes, por selector o arrastre, sin sobrescribir nada y con un resumen. «Abrir con» trabaja sobre una copia y lo dice.
- **Bienvenida**: un documento con casillas que se recorre probando la aplicación, no una visita guiada con globos.
- **Guía para alumnos y profesorado**: un `docs/guia.md` que se lee en el repositorio y también se abre como documento desde la aplicación. Una prueba comprueba que nombra los botones igual que la interfaz.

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

## Búsqueda, navegación y enlaces
- Una sola lista con filtro sirve para la paleta de comandos (`Ctrl+K`), abrir un documento (`Ctrl+P`), el índice (`Ctrl+O`) y las plantillas. Toda acción está en la paleta, por si el navegador se queda su atajo.
- `Ctrl+Shift+F` busca en nombre, contenido y etiquetas, con expresiones regulares, fragmentos y reemplazo en lote con vista previa. Se ejecuta en un worker con un límite de 5 s, porque una expresión regular puede no terminar. Antes de reemplazar guarda una versión.
- `Ctrl+F` busca en el documento, `Ctrl+S` guarda ya, `Ctrl+E` alterna editor y vista previa, y `Ctrl+1/2/3` cambia de vista. En macOS solo cuenta `Cmd`.
- `Tab` y `Shift+Tab` cambian la sangría. `Esc` y después `Tab` sale del editor.
- Enlaces `[[Documento]]`, `[[carpeta/Documento]]` y `[[Documento|texto]]`, con autocompletado, enlaces entrantes y aviso si el destino no existe, con la opción de crearlo.
- Al renombrar o mover un documento, los enlaces que llevan a él se actualizan. Antes se guarda una versión de cada documento que cambia, y un aviso dice cuántos son.

## Persistencia y protección de datos
- IndexedDB con migraciones y almacenes `docs`, `themes`, `assets`, `snapshots`, `tombstones` y `meta`. Las preferencias van en `localStorage`, porque hacen falta antes del primer pintado.
- El texto que se escribe vive fuera de React. Si el editor falla, un `textarea` de emergencia sigue sobre el mismo borrador.
- Autoguardado a los 700 ms, con un máximo de 5 s si no se deja de escribir, y al ocultar o cerrar la página. Al cerrar se escribe además en `localStorage`, que es síncrono, y se recupera en el siguiente inicio.
- Cada guardado indica el hash del que parte. Si otra pestaña guardó algo distinto, el texto propio va a un documento nuevo «(copia en conflicto)»: nunca se sobrescribe ni se mezcla. Coordinación entre pestañas con `BroadcastChannel` y Web Locks.
- Ante `QuotaExceededError`, solo lectura con `Descargar el texto` y `Reintentar`. Sin IndexedDB, la aplicación funciona y avisa de que el texto solo está en la pestaña.
- Versiones manuales y automáticas (antes de sincronizar, reemplazar, renombrar, restaurar o de un cambio grande): hasta 50 por documento, 90 días las automáticas, con comparación por líneas y restauración.
- Solicita `navigator.storage.persist()` y muestra el resultado en `Diagnóstico`. Safari borra los datos de una página tras siete días de uso sin abrirla: avisa una vez.
- **Backup de bóveda**: un archivo con documentos, imágenes, temas, ajustes y lápidas, con SHA-256, escrito y leído por partes para admitir cientos de megabytes. El historial y la contraseña son opcionales. Con contraseña, AES-256-GCM por partes y clave con PBKDF2-SHA-256 y 600.000 vueltas; no se guarda en ningún sitio, y se avisa de ello.
- Importar un backup solo añade. Con el mismo `id` y otro texto se conservan los dos. Se descartan las lápidas del backup cuyo documento exista en el dispositivo; los documentos entran sin `baseRevision` ni `baseHash`, y los que tengan lápida en el dispositivo se recuperan con `id` nuevo y figuran en el resumen. Repetir la importación no crea más copias.
- **Recordatorio de backup**: activado, cada día, configurable de 1 a 30 días. Aparece si hay un cambio de esa antigüedad sin respaldar ni sincronizar, con `Respaldar ahora` y `Posponer 1 día`.
- Las imágenes sin uso se borran tras 30 días.

## Temas del documento
Un tema es una composición, no solo una paleta. Cinco temas originales, minimalistas, cada uno con versión de día y de noche que sigue a la aplicación. No copies el aspecto ni el nombre de otros productos.

| Tema | Idea | Lo que lo identifica | Día: fondo, tinta | Noche: fondo, tinta | Letras |
| --- | --- | --- | --- | --- | --- |
| Cuaderno suizo (por defecto) | Tipografía suiza | Títulos colgados en una columna estrecha, texto en la ancha y un rojo (`#e0001b` de día, `#ff5a4f` de noche) | `#ffffff`, `#111111` | `#121212`, `#ededed` | Hanken Grotesk, JetBrains Mono |
| Grotesco | Cartel | Titular condensado enorme, texto con remates y filetes gruesos | `#e9e9e6`, `#0c0c0c` | `#0c0c0c`, `#e9e9e6` | Special Gothic Condensed One, Source Serif 4, DM Mono |
| Mínimo | Solo tipografía | Tamaño, finura y aire, sin filetes ni colores | `#ffffff`, `#141414` | `#141414`, `#ececec` | Mona Sans, JetBrains Mono |
| Imprenta | Periódico | Cabecera entre filetes, entradilla en cursiva y dos columnas justificadas | `#f4f3ef`, `#161513` | `#171614`, `#e4e1da` | Noto Serif Display, STIX Two Text, Courier Prime |
| Alternativo | Fanzine fotocopiado | Titulares recortados y torcidos, citas a rotulador y fluorescente | `#f5f5f3`, `#0e0e0e` | `#0e0e0e`, `#f0f0ee` | Anton, Permanent Marker, Courier Prime |

- La composición depende del ancho del panel, no de la pantalla: pasa a una columna si no caben dos.
- Las fuentes van con la aplicación, con su licencia. El navegador solo pide las del tema en uso.
- Los colores calculados (texto secundario, avisos, sintaxis) se ajustan a un contraste de 4,5:1.
- Editor de temas propios con vista previa en vivo: colores, tipografías, tamaño, interlineado, ancho, y una de las cinco composiciones. Crear, editar, duplicar, eliminar, importar y exportar. Avisa si los colores elegidos se leen mal.
- Formato JSON: `{ "version": "1.0", "type": "markdown-studio-theme", "checksum": "sha256:...", "theme": {} }`, 64 KB como máximo. Valida y normaliza todos los valores para que un tema importado no pueda inyectar CSS.

## Presentar
- Cualquier documento, sin sintaxis propia. Cada separador `---` empieza una diapositiva; si no hay, lo hacen los encabezados 1 y 2.
- Usa el contenido ya saneado de la exportación, con el tema del documento. Las diapositivas se diseñan a un ancho fijo y se amplían, y lo que no cabe se encoge hasta la mitad y después se desplaza.
- Flechas, espacio, `AvPág`, clic o deslizar el dedo; `F` para la pantalla completa y `Esc` para salir. La pantalla no se apaga si el navegador lo permite. Los botones hacen lo mismo que las teclas, para quien usa un lector de pantalla.

## Exportar
Nombre editable y saneado. Lo largo muestra progreso y se puede cancelar. Se exporta lo que hay en el editor, aunque no se haya guardado.
- `.md` tal cual, y `.zip` con las imágenes, las etiquetas y los favoritos, de un documento o de todos.
- `.html` autocontenido, con las fuentes y las imágenes del dispositivo dentro, fórmulas en MathML y una CSP que impide cualquier script.
- **PDF** con la impresión del navegador, en A4, con texto seleccionable y siempre en colores de día. Portada e índice opcionales, con los datos de las propiedades (`titulo`, `subtitulo`, `autor`, `asignatura`, `curso`, `centro`, `fecha`, también en inglés). Los números de página, también los del índice, solo donde el navegador los admite (Chrome y Edge); donde no, la ventana lo explica.
- `Copiar con formato` para correos y Word, con el aspecto en cada elemento, y `Compartir` con el diálogo del sistema si existe.

## Compartir con un enlace, sin servidor
- El documento va dentro del enlace, detrás de `#doc=`, que el navegador no envía al servidor: JSON con nombre, texto y tema, comprimido con `deflate` y en base64 para direcciones.
- La ventana avisa a partir de 8.000 caracteres, porque algunas aplicaciones cortan los enlaces, y propone enviar el archivo por encima de 60.000. Avisa también de que las imágenes no van dentro y de que quien tenga el enlace puede leerlo.
- Código QR hasta 1.200 caracteres, negro sobre blanco, que se puede ver en grande para proyectarlo.
- Al abrirlo se pregunta antes de guardar la copia. Si ya se guardó una de ese enlace, ofrece volver a ella. Un enlace cortado se detecta y se explica.
- Lo recibido es texto ajeno: limpia el nombre, admite solo temas de serie, limita lo descomprimido a 2 MB y sanea el contenido como cualquier otro.
- Funciona también si el enlace se pega con la aplicación abierta (`hashchange`). Si llega otro mientras se abre la copia del anterior, su ventana no se cierra.

## Sincronización con Google Drive (opcional)
- OAuth con Google Identity Services, cargado solo al usarlo, scope `drive.file`, token en `sessionStorage` y revocación. Cada instalación escribe su `clientId` en Ajustes, con una guía de cinco pasos. Sin activarla no se hace ninguna petición a Google, y una prueba lo comprueba.
- Separa las capas: API de Drive, plan sin efectos, escritura en transacciones y motor. Prueba el motor con un Drive en memoria y varios dispositivos.
- Documentos como `<docId>.md`, con metadatos en `description`, incluidas las marcas de papelera, con backoff y `AbortController`. Automática cada 5 min mientras el token valga.
- Una subida pone `max(revisión remota, base) + 1`. `baseRevision` y `baseHash` son la revisión y el `contentHash` de la última versión que el dispositivo sincronizó en la carpeta actual, y se borran al cambiar de cuenta o de carpeta. `baseData` son los datos que acompañaban a esa versión (nombre, carpeta, etiquetas, favorito, tema y papelera): permite saber qué cambió aquí y qué en otro dispositivo. La subida se anota antes de enviarla (`uploading`), para no crear un conflicto falso si se corta la conexión.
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
- Nombre, carpeta, etiquetas, favorito, tema y papelera se combinan campo a campo. Un texto editado gana a un envío a la papelera.
- Imágenes: viajan las que usa algún documento, después de los textos, comprobadas con su SHA-256. Se retiran de Drive tras 30 días sin uso.
- Temas propios: un archivo por tema. Si cambia en dos dispositivos se conservan los dos.
- Explica en la interfaz que `drive.file` no ve los archivos añadidos a mano, que el permiso dura cerca de una hora y que un borrado definitivo llega a cada dispositivo cuando vuelve a sincronizar.

## PWA
- Manifest `standalone` (`#1d6fe2`, `#1b2432`), iconos SVG y PNG de 192 y 512 px, capturas, accesos rápidos (`Nuevo`, `Buscar`), `file_handlers` para `.md` y `share_target` para recibir texto.
- Sin conexión funciona todo salvo Drive y las imágenes de internet: guarda la aplicación entera, también lenguajes, KaTeX, Mermaid y fuentes. No guardes en caché nada de otros servidores.
- La actualización la decide la persona con un aviso, y antes se guarda el texto. Si no se puede guardar, no se actualiza.
</requisitos>

<restricciones>

## Seguridad
- `src/renderer/SafeHtml.tsx` es el único lugar con `dangerouslySetInnerHTML`, y ESLint lo rechaza en cualquier otro.
- Sanea el contenido con una lista de permitidos: sin `script`, `iframe`, `object`, `embed`, `style`, `form`, manejadores `on*` ni atributo `style`. `ALLOW_DATA_ATTR: false`, con `data-line` permitido expresamente. Solo pasan las clases del renderizador, para que un documento no imite la interfaz, y los `id` llevan prefijo.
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
- KaTeX (`trust: false`) y Mermaid (`securityLevel: 'strict'`) se sanean con un perfil propio, sin relajar el del usuario.
- URL permitidas: `https:`, `http:`, `mailto:` y `data:image/` validado, sin SVG. Enlaces con `rel="noopener noreferrer"` y `referrerpolicy="no-referrer"`.
- CSP en un `<meta>` generado al compilar, compatible con CodeMirror, workers y Google Identity Services, con `object-src 'none'`, `base-uri 'none'` y `form-action 'none'`.
- El registro es local, limitado y sin textos, nombres, direcciones ni tokens. De un error se guarda el tipo, no el mensaje. El diagnóstico se puede exportar.
- Error Boundaries independientes para editor, vista previa y ventanas.

## Accesibilidad (WCAG 2.2 AA)
- Todo operable con teclado, foco visible de 2 px, skip-link y HTML semántico. Ventanas con `<dialog>` nativo.
- Al abrir una ventana, el foco va a su campo o a su acción principal o, si no los hay, a la propia ventana, para que el lector diga el título y no «Cerrar». Al cerrarla vuelve a donde estaba.
- Contraste de 4,5:1 en texto y 7:1 en la barra lateral. Nada se transmite solo con color.
- Con el alto contraste del sistema (`forced-colors`) se distingue lo que está elegido.
- Al 400 % (320 x 256 px) queda sitio para escribir y los nombres largos ocupan varias líneas en lugar de cortarse.
- Los avisos se anuncian una vez, sin repetir el estado de guardado al cerrar cada ventana.
- Escribe `docs/accesibilidad.md` con lo comprobado, cómo y lo que falta, sin afirmar nada que no se haya probado.

## Rendimiento
- Carga inicial: 250 KB gzip como máximo. Total: 900 KB, con los lenguajes de código y sin contar KaTeX, Mermaid ni las fuentes. Un script lo mide en la CI sobre el manifest de Vite.
- Lighthouse en móvil y escritorio: Performance 90 o más, y Accessibility, Best Practices y SEO en 100. LCP de 2,5 s en móvil y 1,2 s en escritorio, TBT de 200 ms y CLS de 0,1.
- Pulsación: p95 inferior a 50 ms con un documento de 100 KB y CPU ralentizada 4x.
- Claves para que quepa:
  - `@codemirror/lang-markdown` importa de forma estática las gramáticas de HTML, CSS y JavaScript (~65 KB). Dale un sustituto mínimo al compilar y descarga la real cuando el documento contenga una etiqueta.
  - Descarga al usarlo todo lo que no haga falta para empezar a escribir: ventanas, vista previa, plantillas, `Ctrl+F`, temas y textos de las ventanas.
  - Agrupa los archivos pequeños comunes y los lenguajes poco habituales con `build.rolldownOptions.output.codeSplitting`.
  - Compón el texto del editor solo cuando alguien lo pida. Con más de 20.000 caracteres, la vista previa y las estadísticas esperan a una pausa. Usa `content-visibility: auto` en los bloques.

Si un presupuesto resulta inviable tras medir, muestra las cifras y propón un ajuste. No recortes funciones ni relajes la verificación para que pase.
</restricciones>

<fases>
1. **Base**: herramientas, CI, estructura adaptable, temas de la aplicación, idiomas, Error Boundaries y tamaño con CodeMirror incluido.
2. **Editor y vista previa**, con el saneado y sus pruebas de seguridad.
3. **Documentos**: persistencia, papelera, borrado definitivo, versiones, importación, búsqueda, backup y recordatorio.
4. **Navegación**: paleta, apertura rápida, índice, enlaces entre documentos y propiedades.
5. **Temas, exportación y presentación**.
6. **PWA**, uso sin conexión y rendimiento.
7. **Google Drive**.
8. **Para clase**: bienvenida, chuleta, plantillas, portada e índice del PDF, enlace con QR, ver el formato al escribir y tablas por celdas.
9. **Acabado**: revisión de accesibilidad, estados vacíos y de error, textos, y capturas en los tres tamaños.
10. **Versión 1.0.0**: `README.md` con capturas, guía en español e inglés, `CHANGELOG.md`, informe de accesibilidad y configuración para publicar como sitio estático en Cloudflare Workers. No publiques: explica los pasos.
</fases>

<criterios_de_aceptacion>
- Todos los requisitos funcionan en móvil, tablet y escritorio, también sin conexión salvo lo indicado.
- Vitest cubre GFM, XSS y URL, SHA-256, propiedades, enlaces, expresiones regulares, versiones, dos pestañas a la vez, lápidas, documentos de más de 100 KB, tareas, importación, `.zip`, backup con y sin contraseña, recordatorio, temas, diapositivas, y enlaces compartidos completos, cortados y maliciosos.
- Los tests de borrado definitivo simulan dos o más dispositivos y cubren: uno sin cambios que vuelve tras un año sin conexión, uno con cambios sin sincronizar, uno que subió una edición antes de conocer la lápida, borrado sin conexión, borrado con ediciones sin subir, interrupción entre publicar la lápida y retirar el archivo, lista remota incompleta, archivo ausente sin lápida, guardado desde otra pestaña y restauración de un backup anterior al borrado.
- Playwright cubre escritorio, tablet y móvil en Chromium, y Firefox, WebKit y un iPhone simulado: teclado, foco, axe en las ventanas, 400 %, alto contraste, movimiento reducido, uso sin conexión, exportación, presentación y un enlace que abre otra persona en un navegador limpio.
- La CI ejecuta tipos, lint, pruebas, build, tamaño, emojis, `npm audit --omit=dev`, Playwright y Lighthouse, y queda en verde.
- La entrega final resume qué se ha construido, el resultado de cada comprobación, y qué falta por verificar y cómo hacerlo.
</criterios_de_aceptacion>
