# ADR 0009: enlaces al renombrar, tamaño y sincronización completa

- Estado: aceptado
- Fecha: 2026-12-29
- Alcance: tres mejoras pedidas por la persona responsable tras probar la aplicación

## Enlaces al cambiar el nombre o la carpeta

1. **Los enlaces siguen al documento.** Sustituye a la decisión 10 del [ADR 0006](0006-navegacion-y-google-drive.md). Se compara a qué documento llevaba cada enlace antes y a cuál llevaría después, y se escriben de nuevo solo los que cambian. Así se cubren también los casos en que otro documento con el mismo nombre se quedaría con el enlace, y los enlaces del propio documento que se mueve.
2. **Solo cambia el destino.** El texto del enlace, la carpeta escrita y la barra `\|` de las tablas se conservan. Lo que está en código no se toca: la posición de cada enlace sale del mismo análisis que la vista previa.
3. **Va en segundo plano y en orden**, sin esperar para cerrar la ventana. Con 1000 documentos y 500 enlaces tarda entre 1,3 y 1,8 s y no bloquea. Si se escribe en un documento mientras tanto, se vuelve a leer.
4. **Antes se guarda una versión de cada documento**, y un aviso dice cuántos han cambiado. Su fecha de modificación no cambia, para no desordenar la lista.
5. **Un nombre con `[`, `]` o `|` no se puede enlazar.** Los enlaces se quedan como estaban y el aviso dice cuántos son.
6. **La papelera queda fuera**: ni se cambian sus enlaces ni se siguen los documentos que están en ella.

## Tamaño

| Medida | Límite | Antes | Ahora |
| --- | --- | --- | --- |
| Inicial | 250 KB | 246,3 KB | 246,7 KB |
| Total | 900 KB | 895,3 KB | 790,9 KB |

7. **C, C++, Rust y Java usan gramáticas ligeras** (`editor/lightLanguages.ts`), que ahorran 84 KB. Aquí las completas solo servían para colorear. Se siguen distinguiendo palabras clave, cadenas, números, comentarios y tipos. Se pierde el color de algunos nombres de funciones y propiedades, y un tipo propio se reconoce por la mayúscula inicial.
8. **GSS y Esper usan la gramática de CSS y la de SQL**, que ya estaban. Tenían una propia de 8 y 11 KB.
9. **Los lenguajes poco habituales son un solo módulo**, sin los 60 archivos intermedios que solo apuntaban a él. Son 7 KB y muchas menos peticiones al instalar.
10. **Se hace al compilar** (`languages.config.ts`), sobre el índice de `@codemirror/language-data`. Si una versión nueva lo cambia, el build falla en lugar de volver a crecer en silencio.

## Google Drive: imágenes

11. **Una imagen no cambia nunca**, así que no hay conflictos: basta con saber quién la tiene. El archivo se llama `<id>.<extensión>`, se ve en Drive y lleva sus datos en `description`.
12. **Los documentos deciden qué viaja.** Se suben las imágenes que usa algún documento y se descargan las que faltan. Las que solo usan las versiones anteriores se quedan en el dispositivo.
13. **Van después de los textos**, que importan más y pesan menos. Si un documento llega antes que su imagen, el hueco se rellena al llegar, sin recargar.
14. **Se retiran de Drive tras 30 días sin uso**, el mismo plazo que en el dispositivo, y nunca con algo pendiente o en conflicto. Si otro dispositivo la vuelve a usar, la sube otra vez.
15. **El contenido se comprueba con su SHA-256** al subir y al descargar. Un archivo cambiado desde Drive se ignora, y quien tenga la imagen buena la sube de nuevo.

## Google Drive: temas propios

16. **Un archivo por tema**, `<id>.theme.json`, con el formato que ya se importa y exporta. La revisión y el hash van en `description`.
17. **Si cambia en dos dispositivos, se conservan los dos**, sin preguntar: la versión de Drive mantiene el `id`, y la de aquí pasa a ser otro tema con «copia en conflicto» en el nombre. Los documentos que lo usaban muestran la de Drive.
18. **Editar gana a borrar**, igual que en los documentos. El archivo de un tema borrado se queda en Drive, vacío y marcado, para que los demás dispositivos lo sepan.
19. **Una versión anterior de la aplicación no ve estos archivos** ni los toca: solo reconoce `.md` y `.deleted`.

## Sin verificar

- Google Drive real: las pruebas usan un Drive simulado, también con bytes de imagen reales. El tiempo máximo de cada petición crece con el tamaño, pensado para 50 KB/s.
