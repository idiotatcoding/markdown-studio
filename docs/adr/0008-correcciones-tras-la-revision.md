# ADR 0008: correcciones tras la revisión

- Estado: aceptado
- Fecha: 2026-12-29
- Alcance: cuatro fallos encontrados al revisar el proyecto terminado

## Backup

1. **El backup pasa a la versión 2.** La 1 unía todo en un solo texto y Chromium fallaba con unos 440 MB de imágenes. Ahora la primera línea lleva los documentos y los datos de cada imagen, con su hash, y después va el contenido de una imagen por línea. Se escribe y se lee por partes, y el archivo sigue siendo un JSON válido.
2. **La suma SHA-256 cubre la primera línea**, y con ella los hashes de las imágenes. Si falta alguna imagen o está dañada, el backup se marca como cambiado y se importa el resto.
3. **Los backups de la versión 1 se siguen importando.** Una aplicación sin actualizar rechaza los de la 2 y pide actualizarse. `schemaVersion` de los datos sigue en 1.

| Medida, 90 imágenes de 4,9 MB (archivo de 617 MB) | Resultado |
| --- | --- |
| Descargar | 16,7 s |
| Leer y comprobar | 5,6 s |
| Importar | 0,8 s |

## Google Drive

4. **La CSP admite `https://oauth2.googleapis.com/revoke`.** Sin esa dirección, el navegador bloqueaba la petición con la que Google retira el permiso.
5. **Solo se dice que se ha desconectado sin más si Google lo confirma.** Google exige un token válido para retirar el permiso: si ya ha caducado, se indica que hay que hacerlo en la cuenta de Google.

## Ventanas

6. **Una ventana se cierra al pulsar fuera solo si la pulsación empezó fuera.** Antes, al seleccionar texto y soltar fuera, se cerraba y se perdía lo escrito.

## Safari

7. **Un aviso, una sola vez, al guardar el primer texto.** Safari [borra lo que guarda una página](https://webkit.org/?p=10218) tras siete días de uso sin interactuar con ella. No aparece en la aplicación añadida a la pantalla de inicio, que cuenta sus propios días. `Diagnóstico` también lo indica.

## Sin verificar

- El borrado y el aviso en Safari real: el aviso se ha probado simulando su identificación en Chromium.
- La retirada del permiso con una cuenta de Google real.
- Un backup de cientos de megabytes en un móvil.
