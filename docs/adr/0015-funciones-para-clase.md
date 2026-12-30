# ADR 0015: acabado, primeros minutos y funciones para clase

- Estado: aceptado
- Fecha: 2026-12-30
- Alcance: cambios pedidos por la persona responsable, que regala la aplicación a sus alumnos

## Primeros minutos

1. **La bienvenida es un documento, no una visita guiada con globos.** Se aprende haciendo lo que la aplicación hace, y nada tapa la pantalla. Sin teclado no menciona atajos, y en un Mac nombra `Cmd`.
2. **La chuleta escribe.** Pulsar un ejemplo lo pone en el cursor, con lo que hay que cambiar seleccionado. Si hay sitio se queda en el panel lateral, donde el índice, y si no, se abre en una ventana.

## Presentación

3. **Un documento cualquiera se puede presentar.** Con separadores `---`, cada uno empieza una diapositiva. Sin ellos, lo hacen los encabezados 1 y 2. No hay sintaxis propia: el archivo sigue siendo Markdown.
4. **Usa el contenido de la exportación**, ya saneado y con las imágenes, las fórmulas y los diagramas listos: al pasar de diapositiva no se carga nada.
5. **Las diapositivas se diseñan a un ancho fijo y se amplían.** Así el texto ocupa lo mismo en un proyector y en un portátil. Lo que no cabe se encoge por pasos hasta la mitad, y a partir de ahí se desplaza.
6. **A pantalla completa, con ratón, al abrir.** Salir con `Esc` cierra la presentación. En un móvil no se fuerza: ya ocupa la pantalla. La pantalla no se apaga mientras se presenta, si el navegador lo permite.

## PDF

7. **La portada sale de las propiedades** y se puede corregir al exportar. Si el documento tiene autoría, la portada y el índice empiezan activados.
8. **Los números del índice se calculan.** Ningún navegador admite todavía `target-counter`. El texto se reparte en columnas del tamaño de la página, que el navegador parte con las mismas reglas que el papel, y cada columna es una página. Se reparte algo menos de lo que cabe, y lo que empieza una página lleva un salto obligado: así al imprimir no se mueve a otra.
9. **Sin números de página, el índice tampoco los lleva.** Firefox y Safari no escriben nada en los márgenes de la página, y un número que no se puede comprobar en el papel no ayuda. La ventana lo explica.

Comprobado con un documento de 45 apartados, tablas, código y avisos, en los cinco temas: los 45 números coinciden con las páginas del PDF en todos.

## Editor

10. **Las propiedades tienen su propia sintaxis.** Markdown leía sus líneas y los guiones de cierre como un encabezado, y se veían en negrita. Mientras no están cerradas, terminan en la primera línea en blanco.

## Tamaño

| Medida | Límite | Antes | Ahora |
| --- | --- | --- | --- |
| Inicial | 250 KB | 249,0 KB | 248,0 KB |
| Total | 900 KB | 828,7 KB | 844,5 KB |

El marco de las ventanas y los estilos de su contenido ya no van en la carga inicial.

## Sin verificar

- La presentación en un proyector o con un mando real, que suele enviar `RePág` y `AvPág`.
- El PDF con el papel, los márgenes o la escala cambiados a mano en la ventana de impresión: los números del índice podrían no coincidir.
