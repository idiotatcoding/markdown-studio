# ADR 0008: correcciones tras la revisión

- Estado: aceptado
- Fecha: 2026-12-29
- Alcance: fallos, riesgos y mejoras encontrados al revisar el proyecto terminado

## Backup

1. **El backup pasa a la versión 2.** La 1 unía todo en un solo texto y Chromium fallaba con unos 440 MB de imágenes. Ahora la primera línea lleva los documentos y los datos de cada imagen, con su hash, y después va el contenido de una imagen por línea. Se escribe y se lee por partes, y el archivo sigue siendo un JSON válido.
2. **La suma SHA-256 cubre la primera línea**, y con ella los hashes de las imágenes. Si falta alguna imagen o está dañada, el backup se marca como cambiado y se importa el resto.
3. **Los backups de la versión 1 se siguen importando.** Una aplicación sin actualizar rechaza los de la 2 y pide actualizarse. `schemaVersion` de los datos sigue en 1.

4. **El historial y la contraseña son opcionales.** Sin marcarlos, el archivo es el de siempre. Las versiones anteriores comparten el texto que se repite, línea a línea, para que el archivo no se multiplique.
5. **Con contraseña, el archivo es un `.backup` cifrado con AES-256-GCM** en partes de 8 MB. La clave sale de la contraseña con PBKDF2-SHA-256 y 600.000 vueltas. Cada parte lleva su posición, así que no se pueden reordenar ni recortar sin que se note. La contraseña no se guarda en ningún sitio: si se pierde, el backup no se puede abrir. Con el recordatorio, un backup con contraseña abre la ventana para volver a pedirla.

| Medida, 90 imágenes de 4,9 MB (archivo de 617 MB) | Resultado |
| --- | --- |
| Descargar | 16,7 s |
| Leer y comprobar | 5,6 s |
| Importar | 0,8 s |

## Google Drive

6. **La CSP admite `https://oauth2.googleapis.com/revoke`.** Sin esa dirección, el navegador bloqueaba la petición con la que Google retira el permiso.
7. **Solo se dice que se ha desconectado sin más si Google lo confirma.** Google exige un token válido para retirar el permiso: si ya ha caducado, se indica que hay que hacerlo en la cuenta de Google.

## Ventanas

8. **Una ventana se cierra al pulsar fuera solo si la pulsación empezó fuera.** Antes, al seleccionar texto y soltar fuera, se cerraba y se perdía lo escrito.

## Safari

9. **Un aviso, una sola vez, al guardar el primer texto.** Safari [borra lo que guarda una página](https://webkit.org/?p=10218) tras siete días de uso sin interactuar con ella. No aparece en la aplicación añadida a la pantalla de inicio, que cuenta sus propios días. `Diagnóstico` también lo indica.

## Documentos

10. **Las propiedades admiten claves con tildes, entre comillas y comentarios**, y un bloque vacío. El editor, la vista previa y el formulario usan la misma detección.
11. **Renombrar, mover y restaurar nunca dejan dos documentos con el mismo nombre en una carpeta**: se añade un número y se avisa. Los enlaces `[[...]]` van por nombre y no sabrían a cuál ir.
12. **Una etiqueta HTML sin cerrar ya no arrastra el resto del documento** a un solo bloque.
13. **La vista previa monta los documentos grandes por partes**, de 100 en 100 bloques. Con 1 MB, la espera más larga baja de 8,7 s a 0,1 s: el principio se ve en 1 s y el documento entero en 14 s, sin bloquear.
14. **Cada pestaña guarda solo la preferencia que cambia**, y no pisa las que cambió otra.
15. **La búsqueda global vuelve a leer los documentos solo si han cambiado.**
16. **Un guardado que se queda a medias al cerrar no crea una copia en conflicto** si el texto llegó a guardarse. Si la papelera no puede guardar antes lo pendiente, avisa.

## Imágenes y `.zip`

17. **Las imágenes también se eligen de un archivo** con la barra o con `/imagen`, o se sueltan en el editor. Pegar imágenes no depende de esto y sigue igual.
18. **El `.zip` se lee y se escribe con código propio**, sobre `CompressionStream`, para no sumar una dependencia. No admite ZIP64 ni archivos cifrados, y comprueba el tamaño y el CRC de cada entrada.
19. **Al importar un `.zip` o una carpeta solo entran las imágenes que usa algún documento.** El resumen dice cuáles se quedaron fuera.

## Tamaño, dependencias y navegadores

20. **El inglés se descarga al elegirlo.** La carga inicial queda en 246,3 KB de 250, y el total en 895,2 de 900. El total es ahora el límite más justo.
21. **`workbox-build` usa `glob` 15**, con `overrides`. La 11 tenía avisos de seguridad que solo afectaban al compilar. El service worker sale igual, con los mismos 471 archivos.
22. **La CI prueba también en Firefox, WebKit y un iPhone simulado.** Quedan en Chromium el service worker y Google Drive.
23. **En una ventana privada de Safari, las imágenes se guardan como bytes.** WebKit no admite allí un `Blob` en IndexedDB y antes fallaban todas. Se prueba una vez por sesión; en los demás casos sigue siendo un `Blob`, que no ocupa memoria al leerlo.
24. **El foco se ve también en Safari al elegir una opción con las flechas**, donde WebKit no aplica `:focus-visible`.
    El archivo `.html` exportado deja además llegar con el teclado al código, las tablas y las fórmulas anchas, que Safari no desplazaría.

## Publicación

25. **Se publica en Cloudflare Workers, solo con archivos estáticos.** Lo eligió la persona responsable: Cloudflare [lo recomienda](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/) frente a Pages en proyectos nuevos. `wrangler` no es una dependencia del proyecto: se descarga al publicar. Probado con `wrangler dev`: cabeceras, uso sin conexión y actualización.

## Sin verificar

- El borrado de datos en Safari real. WebKit de Playwright es el mismo motor, pero no es Safari ni un iPhone.
- La publicación real en Cloudflare, que necesita la cuenta de la persona responsable.
- La retirada del permiso con una cuenta de Google real.
- Un backup de cientos de megabytes en un móvil.
