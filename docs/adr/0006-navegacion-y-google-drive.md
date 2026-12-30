# ADR 0006: navegación, enlaces, propiedades y Google Drive

- Estado: aceptado
- Fecha: 2026-12-29
- Alcance: Fase 6 de la [especificación original](https://github.com/idiotatcoding/markdown-studio/blob/v1.0.0/prompt-markdown-studio.md)

## Navegación

1. **Una sola lista con filtro** (`navigation/Picker.tsx`) sirve para los comandos (`Ctrl+K`), los documentos (`Ctrl+P`) y los encabezados (`Ctrl+O`). Se descarga al abrirla.
2. **Un atajo no sustituye una ventana abierta**, que puede tener algo sin guardar, salvo que sea otra de estas listas o la búsqueda. Tampoco deja que el navegador haga lo suyo.
3. **En macOS solo cuenta `Cmd`.** `Ctrl+K`, `Ctrl+E` y otras son allí de edición de texto. Los atajos se leen por posición si el teclado no es latino.
4. **`Ctrl+1/2/3` y otros se los queda el navegador en una pestaña normal**, según cuál sea. Funcionan en la aplicación instalada, y todas las acciones están en la paleta.
5. **El índice y los enlaces entrantes son un panel a la derecha en escritorio**, cerrado por defecto. En una columna no hay panel: son ventanas a las que se llega desde el menú y la paleta.
6. **El análisis lo hace el mismo worker que la vista previa**, con el mismo Markdown. Así el índice ignora el código y el frontmatter, y sus `id` son los que existen en la vista previa.

## WikiLinks

7. **`[[Documento]]`, `[[carpeta/Documento]]` y `[[Documento|texto]]`.** `[[1]](url)` sigue siendo un enlace normal. Dentro de una tabla, la barra se escribe `\|`.
8. **El destino se busca por nombre, sin distinguir mayúsculas**, primero en la carpeta del documento que enlaza. El autocompletado escribe la carpeta solo si hace falta.
9. **Un enlace a un documento que no existe se distingue** por el subrayado y un texto, no solo por el color. Al abrirlo se propone crearlo.
10. **Renombrar un documento no cambia los enlaces que llevan a él.** Tocar en segundo plano el texto de otros documentos sería una edición que la persona no ha pedido. Los enlaces rotos se ven en la vista previa. *Sustituida por el [ADR 0009](0009-enlaces-tamano-y-sincronizacion.md).*

## Propiedades (frontmatter)

11. **El texto es la única fuente.** El campo `frontmatter?` del modelo queda sin usar: una copia podría contradecir al documento. El panel solo aparece si el documento tiene frontmatter; se añade desde la paleta.
12. **El formulario cambia solo la propiedad tocada**, en el editor, así que se puede deshacer. Los comentarios y el formato del resto se conservan. Antes de aplicarlo se vuelve a leer el YAML: si otra propiedad cambiara, no se aplica y se remite al modo en crudo. Los comentarios que estén dentro de una lista de varias líneas se pierden al editar esa lista.
13. **Los objetos, las anclas y las etiquetas de YAML solo se editan en crudo**, que no se aplica mientras no sea válido.
14. **`js-yaml` solo para leer.** Lo que se escribe son escalares y listas, y se comprueba leyéndolo. Ahorra 4,5 KB.

## Google Drive

15. **Capas:** `drive.ts` habla con la API, `plan.ts` decide sin efectos, `store.ts` escribe en IndexedDB en transacciones y `engine.ts` sigue los cinco pasos de la especificación. Las pruebas usan un Drive en memoria y varios dispositivos con su propia base de datos.
16. **Una subida pone `max(revisión remota, base) + 1`.** Si dos dispositivos suben a la vez la misma revisión con textos distintos, el siguiente que sincroniza lo trata como conflicto.
17. **Drive no tiene escrituras condicionales.** Antes de subir se relee el archivo, lo que deja una ventana muy corta en la que una edición de otro dispositivo se puede sobrescribir en Drive. El otro dispositivo aún la tiene y verá un conflicto; Drive guarda además las versiones anteriores.
18. **Se anota la subida antes de enviarla** (`uploading`). Si se corta la conexión, no se sabe si llegó: al volver se compara con lo que haya, sin crear un conflicto falso.
19. **Nombre, carpeta, etiquetas, favorito, tema y papelera se combinan campo a campo.** Si el mismo campo cambió en los dos lados, gana este dispositivo. Un texto editado gana a un envío a la papelera.
20. **Dos documentos pueden tener el mismo nombre tras sincronizar.** No se renombra nada: el cambio se propagaría.
21. **El documento de bienvenida y el vacío inicial no se suben** mientras no se toquen: habría uno por dispositivo.
22. **Los archivos `.md` duplicados se unen**, con una copia si su texto difiere. Uno con metadatos dañados no se toca ni se elimina.
23. **El token está solo en `sessionStorage`** y no se renueva solo. El estado de Drive aparece en la barra lateral únicamente si la sincronización está activada.
24. **El backup guarda el identificador de cliente, la carpeta y la sincronización automática**, nunca el token. Al importarlo no se activa nada.
25. **La CSP admite de Google** el script de acceso, su marco, su hoja de estilos y `www.googleapis.com`. Sin activar Drive no se hace ninguna petición a Google, y una prueba lo comprueba.

## Presupuesto

| Medida | Límite | Fase 5 | Fase 6 |
| --- | --- | --- | --- |
| Inicial | 250 KB | 244,8 KB | 247,1 KB |
| Total | 900 KB | 850,3 KB | 884,2 KB |

Sin cambiar cómo se reparte el código, la fase habría quedado en 251,0 y 901,2 KB. Se agruparon los 20 archivos pequeños que comparte casi toda la aplicación y los lenguajes de código poco habituales (unos 70, de `cobol` a `z80`): juntos se comprimen mejor. A cambio, el primer bloque en uno de esos lenguajes descarga 84 KB. Todos siguen disponibles.

### Latencia al escribir

Documento de 100 KB, CPU 4x, 80 pulsaciones, una medición de cada vista. Límite: 50 ms de p95.

| Vista | p95 |
| --- | --- |
| Dividido | 32,5 ms |
| Editor | 31,9 ms |
| Dividido, con el panel del índice abierto | 37,4 ms |

## Dependencias

- **`js-yaml` 5.6.2**: lee el frontmatter. Se descarga al desplegar las propiedades.
- **`simple-icons` 16.42.0**: el icono de Google Drive. Solo entra ese.

## Sin verificar

- **El acceso real con Google.** Hace falta un identificador de cliente propio. Las pruebas sustituyen el script de acceso y la API; la CSP, las peticiones, los reintentos y el almacenamiento son reales.
- Los límites de Drive con cuentas y carpetas grandes, y cuánto texto admite `description`, que Google no documenta. La aplicación comprueba que vuelve igual y, si no, falla sin dar por subido el documento.
- Los atajos en macOS, Firefox y Safari.
