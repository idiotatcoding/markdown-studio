# Markdown Studio

Editor para tomar apuntes, escribir trabajos y presentarlos en clase, en el navegador. Gratis, sin cuenta, sin servidor y sin conexión: los documentos se guardan en tu dispositivo.

Es software libre para que lo use, lo cambie y lo comparta quien quiera.

![Unos apuntes de Ciencias: a la izquierda, el texto en Markdown; a la derecha, el resultado con un diagrama y una tabla](public/capturas/escritorio.webp)

| Presentar un documento | Repartir un ejercicio |
| --- | --- |
| ![Una diapositiva con un diagrama y una lista](docs/imagenes/presentacion.webp) | ![Ventana con el enlace de un documento y su código QR](docs/imagenes/enlace.webp) |

| En oscuro, con la chuleta al lado | En el móvil |
| --- | --- |
| ![El editor en oscuro con el tema Imprenta y la chuleta de Markdown abierta](docs/imagenes/oscuro.webp) | <img src="public/capturas/movil.webp" width="240" alt="Los mismos apuntes en la pantalla de un móvil" /> |

- **Para usarla:** [guía para alumnos y profesorado](docs/guia.md) ([in English](docs/guide.md)). También está dentro de la aplicación, en `Ajustes` > `Guía de la aplicación`.
- **Para publicarla en tu centro:** [cómo hacerlo gratis](#publicar), sin escribir código.
- **Qué ha cambiado:** [historial de versiones](CHANGELOG.md).

## Qué hace

- **Editor** con resaltado, plegado, autocompletado, barra de formato, comandos con `/`, pegado inteligente, corrector ortográfico del navegador y modos Focus y Typewriter. Se puede escribir viendo ya el formato, con las marcas de Markdown solo donde está el cursor, y editar las tablas por celdas.
- **Vista previa** sincronizada con el editor, con una división que se puede mover: GFM, tareas, notas al pie, avisos, código, fórmulas con KaTeX y diagramas con Mermaid.
- **Documentos** con carpetas en árbol, orden, selección múltiple, etiquetas, favoritos, papelera, 15 plantillas, historial de versiones e importación de archivos `.md`, carpetas y `.zip` con imágenes.
- **Para empezar**: un documento de bienvenida que se recorre probando y una chuleta de Markdown que se queda abierta al lado y escribe el ejemplo que pulses.
- **Enlaces entre documentos** con `[[Documento]]`, que se actualizan al cambiar un nombre, enlaces entrantes, índice y propiedades YAML.
- **Búsqueda** en todos los documentos, con expresiones regulares y reemplazo.
- **Cinco temas** de documento minimalistas diseñados para esta aplicación (Cuaderno suizo, Grotesco, Mínimo, Imprenta y Alternativo), con versión de día y de noche. Se escribe con la misma letra y el mismo papel con los que se lee. Además, editor de temas propios y tema claro u oscuro de la aplicación.
- **Imágenes** pegadas, soltadas o elegidas de un archivo, guardadas en el dispositivo.
- **Compartir sin servidor**: un enlace o un código QR con el documento dentro. Cada persona que lo abre guarda su copia.
- **Presentación** a pantalla completa de cualquier documento, con una diapositiva por apartado o por cada separador `---`.
- **Tarjetas de repaso**: cada línea `Pregunta :: Respuesta` es una tarjeta. Las que se saben vuelven cada vez más tarde.
- **Para hoy**: las tarjetas que toca repasar, reunidas de todos los documentos.
- **Examen de prueba** para imprimir: una hoja con preguntas al azar, sacadas de las tarjetas, y otra con las soluciones.
- **Repasar tapando**: el documento entero con las negritas tapadas, para decirlas de memoria antes de destaparlas.
- **Exportación** a `.md`, `.html` autocontenido, PDF, con portada, índice y números de página si quieres, y `.zip` con las imágenes, las etiquetas y los favoritos. También se puede copiar con formato, para pegar en un correo o en Word, y compartir.
- **Backup** de todo en un archivo, con recordatorio, y con contraseña si quieres.
- **Sincronización opcional con Google Drive** de los documentos, sus imágenes y los temas propios.
- **Accesibilidad** cuidada: teclado, lector de pantalla, alto contraste y ampliación. [Qué se ha comprobado y qué falta](docs/accesibilidad.md).
- Interfaz en español e inglés.

## Empezar a desarrollar

Requiere Node.js 24 o posterior; la CI usa el 26.

```sh
npm install
npm run dev
```

También funciona con [pnpm](https://pnpm.io/es/) 10.34 o posterior, que instala más rápido y comparte los paquetes entre proyectos para ocupar menos:

```sh
pnpm install
pnpm run dev
```

Los demás comandos son iguales: cambia `npm run` por `pnpm run`. Si pasas de uno a otro, borra antes `node_modules`.

El modo sin conexión y la política de seguridad de contenido solo existen en el build:

```sh
npm run build
npm run preview
```

### Publicar

`dist/` es un sitio estático. Necesita:

- **HTTPS.** Sin él, el navegador bloquea funciones que la aplicación necesita para guardar y para trabajar sin conexión. `localhost` es la excepción.
- **La raíz del dominio** (`https://notas.ejemplo.com/`). En una subcarpeta no funciona.
- **`sw.js` e `index.html` sin caché prolongada** (`Cache-Control: no-cache`), para que lleguen las versiones nuevas. Los archivos de `assets/` llevan su hash en el nombre y se pueden guardar para siempre.

Para probarlo en local con las cabeceras de Cloudflare, sin publicar nada: `npx wrangler dev`, después de `npm run build`.

La política de seguridad va en el HTML. La cabecera `Content-Security-Policy: frame-ancestors 'none'`, que impide mostrar la aplicación dentro de otra página, solo se puede enviar desde el servidor.

#### En Cloudflare Workers

`wrangler.jsonc` y `public/_headers` ya lo dejan preparado: raíz del dominio, cabeceras y caché. No hay código en el servidor.

1. En el [panel de Cloudflare](https://dash.cloudflare.com/), abre `Workers & Pages`, pulsa `Create application`, elige `GitHub` y después este repositorio.
2. Deja el nombre `markdown-studio`, el mismo de `wrangler.jsonc`. Compila con `npm ci && npm run build` y publica con `npx wrangler deploy`.
3. Añade la variable de compilación `SKIP_DEPENDENCY_INSTALL` con el valor `1`. Como hay archivos de bloqueo de npm y de pnpm, así no depende de cuál elija Cloudflare, cuyo pnpm por defecto (9.10) no sirve.
4. Pulsa `Save and Deploy`. La aplicación queda en `https://markdown-studio.<tu-subdominio>.workers.dev`, y cada cambio en `main` se publica solo.

Si la compilación no encuentra Node 26, que pide `.nvmrc`, añade la variable de compilación `NODE_VERSION` con el valor `24`.

Elige el dominio antes de empezar a escribir en ella: los documentos no pasan de uno a otro.

Los datos pertenecen al dominio: si lo cambias, exporta antes un backup e impórtalo en el nuevo.

## Atajos

En macOS, `Cmd` sustituye a `Ctrl`. Si el navegador se queda un atajo, como suele ocurrir con `Ctrl+1` en una pestaña normal, la acción está en la paleta de comandos.

| Atajo | Acción |
| --- | --- |
| `Ctrl+K` | Paleta de comandos |
| `Ctrl+P` | Abrir un documento |
| `Ctrl+O` | Índice del documento |
| `Ctrl+Shift+F` | Buscar en todos los documentos |
| `Ctrl+F` | Buscar y reemplazar en el documento |
| `Ctrl+S` | Guardar ya |
| `Ctrl+E` | Alternar editor y vista previa |
| `Ctrl+1`, `Ctrl+2`, `Ctrl+3` | Editor, vista previa y dividido |
| `Ctrl+Z`, `Ctrl+Shift+Z` | Deshacer y rehacer |
| `Tab`, `Shift+Tab` | Cambiar la sangría o, en una tabla, de celda |
| `Entrar` en una tabla | Celda de debajo. En una fila vacía, salir de la tabla |
| `Esc` y después `Tab` | Salir del editor con el teclado |
| `/` al principio de una línea | Insertar un bloque |
| `[[` | Enlazar otro documento |
| `Ctrl+clic` en un enlace `[[...]]`, o en cualquiera con el formato a la vista | Abrirlo |

## Para clase

- **Plantillas**: `Apuntes`, `Trabajo de clase`, `Práctica` y `Presentación`.
- **Presentar**: el botón está junto a `Exportar` y, en un móvil, en el menú. Se avanza con las flechas, el espacio, un clic o deslizando el dedo. `F` cambia la pantalla completa y `Esc` sale. Si el documento tiene separadores `---`, cada uno empieza una diapositiva. Si no, lo hacen los encabezados 1 y 2.
- **Repartir un ejercicio**: `Exportar` y después `Compartir con un enlace`. El texto va comprimido detrás de `#`, que el navegador no envía al servidor. Caben unas 2.200 palabras antes de llegar a los 8.000 caracteres, donde la ventana avisa de que algunas aplicaciones cortan el enlace, y unas 250 para que haya código QR. Las imágenes no van dentro.
- **Repasar con tarjetas**: con `Pregunta :: Respuesta` en una línea, la vista previa ofrece `Repasar`. También está en la paleta de comandos. `Espacio` enseña la respuesta, `2` es «La sabía» y `1`, «No la sabía». El progreso se guarda en el dispositivo y va en el backup, pero no en Google Drive.
- **Para hoy**: está en la barra lateral, en el menú del móvil y en la paleta. Reúne las tarjetas que vuelven a tocar, de todos los documentos. Aparte salen las que no se han empezado.
- **Examen de prueba**: está en `Para hoy` y en la paleta. Se eligen los documentos y el número de preguntas. Deja renglones para contestar, más si la respuesta es larga, y pone las soluciones en otra hoja con los mismos números. Cada vez que se imprime salen otras preguntas o en otro orden.
- **Repasar tapando**: el botón está junto a `Presentar` y, en un móvil, en el menú. Tapa todo lo que esté en negrita, salvo en los títulos y los enlaces. Se destapa pulsando cada texto, con `Espacio` o `Intro`, o con `Destapar la siguiente`. No cambia el documento ni guarda nada.
- **Portada del PDF**: se rellena con las propiedades del documento, y se puede corregir al exportar. Valen en español o en inglés: `titulo`, `subtitulo`, `autor`, `asignatura`, `curso`, `centro` y `fecha`.
- **Números de página**: los escriben Chrome y Edge, también en el índice. En Firefox y Safari el índice sale con enlaces y sin números.

## Dónde están los datos

Los documentos, las imágenes y los temas propios se guardan en IndexedDB, y las preferencias en `localStorage`, en el navegador donde escribes. Si borras los datos del sitio, se pierden: haz backups o activa la sincronización.

- **El backup** incluye documentos, imágenes, temas propios, el progreso de las tarjetas, ajustes y registro de borrados. El historial de versiones y la contraseña son opcionales. Con contraseña va cifrado, y sin ella no se puede abrir: la aplicación no la guarda. Al importarlo no se sobrescribe ni se elimina nada.
- **Safari borra lo que guarda una página** tras [siete días de uso sin abrirla](https://webkit.org/?p=10218). La aplicación avisa una vez. Protegen de ello un backup, la sincronización o añadirla a la pantalla de inicio, donde empieza vacía: hay que importar en ella un backup.
- **Borrar un documento de la papelera** es definitivo. Queda una marca sin nombre ni contenido, que evita que otro dispositivo o un backup antiguo lo devuelva sin avisar.
- **La aplicación no envía datos a nadie**, salvo a tu Google Drive si lo activas. Si un documento contiene imágenes de internet, el navegador las pide a su servidor al mostrarlas. El corrector es el del navegador: si en Chrome has activado la revisión mejorada, Chrome envía a Google el texto que revisa.
- **Diagnóstico** muestra el espacio usado y los fallos. Su archivo no contiene textos ni nombres de documentos.

## Google Drive

Cada instalación usa su propio identificador de cliente de OAuth. No es un secreto y se escribe en la aplicación, no en el código.

1. Crea un proyecto en la [consola de Google Cloud](https://console.cloud.google.com/).
2. Habilita Google Drive API.
3. Configura la pantalla de consentimiento para usuarios externos y añade tu cuenta como usuario de prueba.
4. Crea un cliente de tipo «Aplicación web» y añade el origen donde abres la aplicación, por ejemplo `https://notas.ejemplo.com`. Para probar en local, añade `http://localhost:5173` (`npm run dev`) o `http://localhost:4173` (`npm run preview`).
5. En `Ajustes y sincronización`, activa la sincronización, pega el identificador, guarda y pulsa `Conectar con Google`.

Ten en cuenta que:

- El permiso (`drive.file`) solo alcanza a los archivos que crea la aplicación. Los que añadas a mano a la carpeta no aparecen.
- Google lo concede durante cerca de una hora. Al caducar, la sincronización se detiene y un aviso permite volver a conectar.
- Si un documento cambia en dos dispositivos, la aplicación pregunta y conserva los dos textos mientras tanto.
- Las imágenes se sincronizan si algún documento las usa. Las que llevan 30 días sin uso se retiran de Drive, que las guarda otros 30 en su papelera.
- Si un tema propio cambia en dos dispositivos a la vez, se conservan los dos.

## Desarrollo

| Comando | Qué hace |
| --- | --- |
| `npm run typecheck` | Comprueba los tipos |
| `npm run lint` | ESLint, sin avisos permitidos |
| `npm test` | Pruebas unitarias y de componentes |
| `npm run build` | Genera `dist/` |
| `npm run check:size` | Límites de tamaño: 250 KB iniciales y 900 KB en total, con gzip |
| `npm run check:emojis` | Comprueba que no haya emojis |
| `npm run test:e2e` | Playwright en Chromium (escritorio, tablet y móvil), Firefox y WebKit (escritorio y iPhone) |
| `npm run lhci`, `npm run lhci:desktop` | Umbrales de Lighthouse en móvil y escritorio |
| `npm run measure:typing` | Latencia al escribir con 100 KB y CPU 4x |

`check:size`, `test:e2e`, `lhci` y `measure:typing` necesitan el build. Playwright y la medición de latencia necesitan `npx playwright install`, y Lighthouse, Chrome. Para probar solo en uno: `npm run test:e2e -- --project=escritorio`.

### Dependencias

Hay dos archivos de bloqueo, `package-lock.json` y `pnpm-lock.yaml`, con las mismas versiones. Al cambiar una dependencia, actualiza los dos:

```sh
npm install <paquete>
pnpm import
```

`pnpm import` copia en `pnpm-lock.yaml` las versiones de `package-lock.json`. Si alguna se publicó hace menos de un día, pnpm pone otra anterior: espera a que pase ese plazo. Los `overrides` están en `package.json` para npm y en `pnpm-workspace.yaml` para pnpm. TypeScript sigue en la versión 6 porque `typescript-eslint` aún no admite la 7.

### Estructura

```text
src/
  editor/       CodeMirror, comandos, pegado y modos
  renderer/     Markdown a HTML en un worker, y saneado
  preview/      vista previa, tareas, scroll sincronizado
  documents/    modelo, guardado, papelera, versiones e importación
  storage/      IndexedDB, imágenes y SHA-256
  sync/         Google Drive: plan, motor, conflictos y acceso
  navigation/   paleta, apertura rápida, índice y enlaces
  frontmatter/  propiedades YAML
  search/       búsqueda global en un worker
  themes/       temas de documento
  export/       .md, .html y PDF, con su portada y su índice
  present/      modo presentación
  review/       tarjetas de repaso y su calendario, y repasar tapando
  share/        enlace con el documento dentro y su código QR
  backup/       backup y recordatorio
  pwa/          actualización y "Abrir con"
  shell/        cabecera, barras y ventanas
  state/        borrador, preferencias y registro
  i18n/         textos en español e inglés
e2e/            pruebas de navegador
scripts/        tamaño del build, emojis y latencia al escribir
docs/guia.md    la guía, que también se abre desde la aplicación
docs/adr/       por qué se decidió cada cosa
docs/prompt-markdown-studio.md
                la especificación original, de la que partió la aplicación
docs/prompt-markdown-studio-1.0.md
                el prompt para construir la versión 1.0 desde cero con Claude
```

Reglas que conviene conocer antes de cambiar algo:

- El HTML solo entra en la página por `src/renderer/SafeHtml.tsx`, ya saneado. ESLint rechaza `dangerouslySetInnerHTML` en cualquier otro sitio.
- El texto que se escribe vive en `src/state/draft.ts`, fuera de React: si falla una parte de la interfaz, no se pierde.
- Un documento y su marca de borrado cambian siempre en la misma transacción de IndexedDB.
- Lo que no hace falta para empezar a escribir se descarga al usarlo.

El motivo de cada decisión está en [docs/adr](docs/adr/README.md).

## Límites conocidos

- El acceso real a Google Drive y el uso en Safari y en móviles reales no están verificados. Las pruebas usan Chromium, Firefox, WebKit y un Google simulado.
- "Abrir con" depende del navegador y trabaja sobre una copia: no cambia el archivo original. Ni eso ni la instalación se han probado desde un sistema operativo real.
- Los `.zip` de más de 2 GB o cifrados no se importan.
- Sin conexión no se ven las imágenes de internet.
- La falta de espacio en el dispositivo se ha probado simulando el error.
- Los enlaces con un documento dentro no se han probado en cada aplicación de mensajería.
- La cabecera y los números de página del PDF, también los del índice, solo salen en Chrome y Edge. El índice los calcula para un A4 sin cambiar la escala en la ventana de impresión. La impresión a PDF no se ha probado en móviles reales.

## Licencia

[MIT](LICENSE).

Las fuentes de los temas tienen la SIL Open Font License 1.1, menos Permanent Marker, que tiene la Apache License 2.0: ver [fuentes.txt](public/fuentes.txt).
