# ADR 0003: documentos y persistencia

- Estado: aceptado
- Fecha: 2026-12-29
- Alcance: Fase 3 de la [especificación original](https://github.com/idiotatcoding/markdown-studio/blob/v1.0.0/prompt-markdown-studio.md)

## Guardado

1. **Se compara antes de escribir.** Cada guardado indica el hash del texto del que parte. Si otra pestaña ha guardado otro distinto, el texto propio va a un documento nuevo, `(copia en conflicto)`. Nunca se sobrescribe ni se mezcla.
2. **El debounce de 700 ms tiene un máximo de 5 s**: al escribir sin pausas no llegaría a guardar.
3. **Al cerrar se escribe también en `localStorage`**, que es síncrono. IndexedDB no lo es y el navegador puede cortarlo. Lo que quede se guarda en el siguiente inicio con las mismas reglas.
4. **El documento se lee antes del primer pintado.** Mostrar un editor vacío invitaría a escribir en él.
5. **Sin IndexedDB, la aplicación funciona** y avisa de que el texto solo está en la pestaña.
6. **Con la cuota agotada** se pasa a solo lectura, con `Descargar el texto` y `Reintentar`. No se puede cambiar de documento con texto sin guardar.
7. **Web Locks** evita que dos pestañas importen un backup o limpien a la vez. El resto se resuelve con transacciones.

## Documentos

8. **IndexedDB pasa a la versión 2**, que añade los almacenes que faltaban. `schemaVersion` sigue en 1: es el formato de los datos y del backup.
9. **En memoria solo están los datos de cada documento**, no el texto.
10. **Los nombres no se repiten dentro de una carpeta**, pero sí entre carpetas, para poder importar varios `README`.
11. **Cambiar carpeta, etiquetas o favorito no altera `modificado`**: la lista saltaría de orden.
12. **Un documento de la papelera se abre en solo lectura.**

## Borrado definitivo

13. **El conflicto no se guarda, se deduce**: un documento presente cuyo `id` tiene lápida. En esta fase solo aparece cuando otra pestaña tenía texto sin guardar. Las reglas para lápidas de otros dispositivos llegan con Drive, en la Fase 6.
14. **Se vuelve a comprobar que sigue en la papelera** dentro de la transacción, por si se restauró en otra pestaña durante la confirmación.

## Versiones

15. **Cambio grande**: quitar o sustituir 1000 caracteres, o la mitad de un texto cuando son 200 o más.
16. **Retención**: 50 por documento. Las automáticas caducan a los 90 días y se descartan antes que las manuales.

## Búsqueda

17. **En un worker con límite de 5 s**: una expresión regular puede no terminar nunca y bloquearía la escritura y el guardado.
18. **El reemplazo solo cambia el contenido** y solo lo que muestra la vista previa. Si un documento cambia entretanto, se deja como está.

## Backup

19. **Un JSON con SHA-256 del contenido, de cada documento y de cada imagen.** No incluye el historial.
20. **Importar solo añade.** Con el mismo `id` y otro texto se conservan los dos. Un documento cuyo hash no coincide se importa aparte como `(dañado)`. Repetir la importación no crea más copias.
21. **Las lápidas del backup se aplican antes que sus documentos.** Un documento con lápida dentro del propio backup se recupera con otro `id`.
22. **Descargar el archivo cuenta como respaldar**: el navegador no informa de si se llegó a guardar.
23. **Las imágenes sin uso se borran tras 30 días** sin que las use ningún documento ni versión. Una imagen cortada de un documento puede pegarse en otro días después.

## Presupuesto

| Medida | Límite | Fase 2 | Fase 3 |
| --- | --- | --- | --- |
| Inicial | 250 KB | 228,5 KB | 241,7 KB |
| Total | 900 KB | 777,2 KB | 814,3 KB |

La búsqueda dentro del documento (`Ctrl+F`) se descarga medio segundo después de abrir y ahorra 5,6 KB iniciales. Las ventanas y sus textos también van bajo demanda.

**Riesgo:** quedan unos 8 KB iniciales para las fases 4 a 6. Lo siguiente que se puede separar es el idioma que no se usa (unos 2,5 KB) y los estilos de las ventanas (en torno a 1 KB).

## Rendimiento

Documento de 100 KB, CPU 4x, vista dividida, p95 de tres mediciones alternas: 61, 38 y 38 ms en la Fase 2, y 51, 38 y 45 ms en la Fase 3. La diferencia está dentro de la variación entre mediciones. El objetivo de 16 ms sigue siendo de la Fase 5.
