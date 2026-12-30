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

## Fase 5: instalación, uso sin conexión y rendimiento (completa)

- Aplicación instalable que funciona entera sin conexión, con aviso de versión nueva que guarda antes de actualizar.
- "Abrir con" para archivos `.md` en los navegadores compatibles.
- Registro de tiempos y fallos en `Diagnóstico`, con archivo descargable sin contenido.
- En vista dividida, la pulsación con 100 KB y CPU 4x baja de 81-92 a 35-38 ms (p95); en la vista Editor apenas cambia. El objetivo pasó de 16 a 50 ms.
- [ADR 0005](docs/adr/0005-pwa-y-rendimiento.md), con las cifras y la decisión.

## Fase 6: navegación, enlaces, propiedades y Google Drive (completa)

- Paleta de comandos, apertura rápida, índice y todos los atajos de la especificación.
- WikiLinks con autocompletado, navegación, creación y enlaces entrantes.
- Propiedades YAML en formulario o en crudo.
- Sincronización con Google Drive, con lápidas, conflictos y borrados entre dispositivos. Falta probar el acceso real, que necesita un identificador de cliente.
- [ADR 0006](docs/adr/0006-navegacion-y-google-drive.md), con las decisiones, las cifras y lo que no se ha verificado.

## Fase 7: verificación final (completa)

- Repaso de cada requisito y criterio de aceptación. Se corrigió `Ctrl+Shift+Z`, que no rehacía en Windows.
- `README.md` con uso, publicación, atajos, Google Drive, privacidad y estructura.
- [ADR 0007](docs/adr/0007-verificacion-final.md), con dónde se comprueba cada criterio y lo que queda sin verificar.

## Correcciones tras la revisión

- El backup admite cientos de imágenes: se escribe y se lee por partes. Los archivos anteriores se siguen importando.
- Al desconectar Google Drive se retira de verdad el permiso, y se avisa si Google no lo confirma.
- Seleccionar texto y soltar fuera de una ventana ya no la cierra.
- Aviso en Safari de que puede borrar los documentos.
- Propiedades con tildes y comentarios, nombres sin repetir en una carpeta y HTML sin cerrar.
- Los documentos de 1 MB ya no bloquean la vista previa.
- Las preferencias no se pisan entre pestañas, y cerrar mientras se guarda no crea copias en conflicto.
- Imágenes desde un archivo o soltándolas, y `.zip` con imágenes al importar y al exportar.
- Backup con historial y contraseña, opcionales.
- En Safari, las imágenes se guardan también en una ventana privada.
- CI en Firefox y WebKit, `npm audit` sin avisos y el inglés bajo demanda.
- [ADR 0008](docs/adr/0008-correcciones-tras-la-revision.md), con las decisiones.

## Enlaces, tamaño y sincronización completa

- Al cambiar el nombre o la carpeta de un documento, los enlaces `[[...]]` lo siguen. Antes se guarda una versión de cada documento que cambia.
- El tamaño total baja de 895 a 791 KB: se colorean los mismos lenguajes con menos código.
- Google Drive sincroniza también las imágenes que usan los documentos y los temas propios.
- [ADR 0009](docs/adr/0009-enlaces-tamano-y-sincronizacion.md), con las decisiones.

## Más temas y plantillas

- Nueve temas más, 18 en total: Solarized, Sepia, Editorial, Latte, Contrast, Dracula, Gruvbox, Tokyo Night y Mocha.
- Nueve plantillas más, 12 en total: acta, plan semanal, plan de proyecto, apuntes, informe, currículum, decisión, informe de error y registro de cambios.
- `Nuevo` abre las plantillas en una ventana con buscador. También están en la paleta de comandos y al escribir `/`.
- [ADR 0010](docs/adr/0010-mas-temas-y-plantillas.md), con las decisiones.

## Cinco temas propios

- Cuaderno suizo, Grotesco, Mínimo, Imprenta y Alternativo sustituyen a los 18 anteriores. Se eligieron sobre una vista previa antes de programarlos, y llevan sus fuentes, también en el `.html` exportado.
- Cada tema tiene versión de día y de noche, que sigue el tema claro u oscuro de la aplicación.
- La zona de escritura usa la letra y el papel del tema, sin números de línea y con las marcas de Markdown en segundo plano.
- Los documentos con un tema retirado se ven con el más parecido y conservan el dato original.
- Los temas propios pueden partir de cualquiera de las cinco estructuras. Los que ya existían no cambian.
- [ADR 0011](docs/adr/0011-temas-propios.md), con la valoración de los anteriores y las decisiones.

## Lista, nombre del documento y corrector

- La lista de documentos ocupa el sitio que tenían las miniaturas de los temas y tres accesos, que están ahora en `Ajustes`.
- La cabecera muestra el nombre y la carpeta del documento abierto. Al pulsarlo se cambia el nombre.
- El corrector ortográfico del navegador está activado y no revisa el código. Se puede desactivar en `Ajustes`.
- [ADR 0012](docs/adr/0012-lista-nombre-y-corrector.md), con las decisiones.

## Barra de formato, carpetas y copiar con formato

- La barra de formato reúne los títulos en un menú y deja delante lo que más se usa.
- Las carpetas se ven como un árbol, se les puede cambiar el nombre y la lista se puede ordenar. Se pueden mover o enviar a la papelera varios documentos a la vez.
- `Copiar con formato` sirve para pegar en Word o en un correo, y `Compartir` usa el diálogo del sistema.
- [ADR 0013](docs/adr/0013-barra-carpetas-y-copiar.md), con las decisiones.

## Escribir viendo el formato y mejoras pendientes

- `Ver el formato al escribir` oculta las marcas de Markdown salvo donde está el cursor, y dibuja tablas, imágenes, fórmulas y diagramas. Empieza desactivado.
- Las tablas se recorren con `Tab` y `Entrar`, y unos botones añaden, quitan y alinean filas y columnas.
- La división de la vista dividida se puede mover, y el tamaño del texto es un ajuste.
- En un móvil, la barra de formato está abajo, encima del teclado.
- `Todo en Markdown` conserva las etiquetas y los favoritos, y al importar se leen.
- Un aviso permite volver a conectar Google Drive cuando caduca su permiso.
- Los botones muestran su atajo, `Buscar en todo` empieza con los documentos recientes, y la aplicación instalada tiene accesos rápidos y recibe texto de otras.
- [ADR 0014](docs/adr/0014-escribir-con-formato.md), con las decisiones.

## Acabado y funciones para clase

- Repaso de todas las pantallas en ordenador, tablet y móvil: espacios, ventanas, estados vacíos, unidades, casillas marcadas y una animación breve al abrir ventanas y menús.
- La bienvenida es un recorrido en tres pasos, adaptado a si hay teclado o no.
- Chuleta de Markdown en el panel lateral o, en pantallas estrechas, en una ventana. Cada ejemplo se escribe al pulsarlo.
- Tres plantillas más, 15 en total: trabajo de clase, práctica y presentación.
- PDF con portada, índice y números de página.
- Modo presentación con el tema del documento.
- Las propiedades del principio ya no se ven como un título en el editor.
- [ADR 0015](docs/adr/0015-funciones-para-clase.md), con las decisiones.

## Compartir con un enlace, accesibilidad y versión 1.0

- `Compartir con un enlace` mete el documento comprimido en el propio enlace, con un código QR. Quien lo abre guarda su copia y, si repite el enlace, vuelve a ella.
- Revisión de accesibilidad con teclado, contraste, ampliación al 400 % y el lector de pantalla Orca. El resultado y lo que falta, en [accesibilidad.md](docs/accesibilidad.md).
- Guía para alumnos y profesorado, en español y en inglés, que también se abre desde la aplicación.
- Capturas en el README y al instalar la aplicación, e historial de versiones.
- [ADR 0016](docs/adr/0016-compartir-con-un-enlace.md), con las decisiones.

## Pendiente

- Probar Google Drive con un identificador de cliente real.
- Publicar la aplicación: la configuración para Cloudflare Workers está lista y falta conectar la cuenta.

## Decisiones abiertas

- Ninguna.

## Límites actuales

- El acceso real a Google Drive no está verificado: las pruebas usan un Google simulado.
- Un backup con contraseña no se puede abrir si se olvida.
- Los `.zip` de más de 2 GB o cifrados no se importan.
- Sin conexión no se ven las imágenes de internet. La instalación y "Abrir con" no se han probado desde un sistema operativo real.
- El agotamiento de la cuota se ha probado simulando el error, no llenando un dispositivo.
- De los lectores de pantalla solo se ha probado Orca, en Linux. Faltan NVDA, JAWS, VoiceOver y TalkBack.
- Los enlaces con un documento dentro no llevan imágenes, y no se han probado en cada aplicación de mensajería.
- Firefox y WebKit se prueban en la CI. Safari real, no.
- La impresión a PDF solo se ha probado en Chromium de escritorio, no en móviles reales.
