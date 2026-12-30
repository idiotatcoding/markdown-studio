# ADR 0014: escribir viendo el formato y mejoras pendientes

- Estado: aceptado
- Fecha: 2026-12-29
- Alcance: últimos cambios del análisis de la aplicación, pedidos por la persona responsable

## Escribir viendo el formato

1. **El documento sigue siendo Markdown.** Solo cambia cómo se dibuja en el editor, con decoraciones de CodeMirror sobre el mismo árbol de sintaxis. Un editor visual aparte reescribiría el Markdown de la persona al guardar.
2. **Las marcas aparecen donde está el cursor**: en los títulos y las citas, en su línea; en la negrita, los enlaces y lo demás, solo en ese trozo. Mientras se arrastra el ratón no cambia nada, para que el texto no se mueva debajo de la selección.
3. **Las tablas, las fórmulas y los diagramas se dibujan enteros** y pasan a texto al entrar en ellos. Las fórmulas y los diagramas usan los componentes de la vista previa, con su mismo saneado. Las tablas se crean con elementos y texto, sin interpretar HTML.
4. **Empieza desactivado** y se recuerda en cada dispositivo. Es otro botón de la barra de formato. Así nadie se encuentra el editor cambiado, y quien no lo use no descarga nada al arrancar.
5. **`Ctrl` + clic abre un enlace**, porque su dirección queda oculta.
6. **Lo que se queda como texto**: el HTML, las notas al pie, los enlaces por referencia, y las tablas, fórmulas en bloque y diagramas que están dentro de una lista o una cita.

## Tablas

7. **`Tab` pasa a la celda siguiente y `Entrar`, a la de debajo.** Después de la última se añade una fila, y `Entrar` en una fila vacía sale de la tabla. `Esc` y después `Tab` sigue saliendo del editor.
8. **Los botones de filas y columnas salen debajo del editor**, y solo dentro de una tabla. Encima de ella taparían el texto. Cada cambio alinea las columnas.

## Pantalla

9. **La división se arrastra o se mueve con las flechas**, entre el 20 y el 80 %. El doble clic la devuelve a su sitio.
10. **El tamaño del texto es un ajuste del dispositivo**, no del tema: cambia en el editor y en la vista previa, y no en lo que se exporta.
11. **En un móvil, la barra de formato está siempre abajo**, y no solo con el teclado abierto: si cambiara de sitio al empezar a escribir, el texto saltaría. La aplicación se ajusta a la parte visible con `visualViewport`, igual en Android y en iPhone: `interactive-widget` solo sirve en Android.

## Entrada y salida

12. **`Todo en Markdown` escribe las etiquetas y los favoritos en las propiedades** `tags` y `favorite`, sin tocar las demás. Al importar cualquier `.md` se leen. Si el YAML no se puede leer, el texto no cambia. El `.md` de un solo documento sigue saliendo tal cual.
13. **La aplicación instalada recibe texto de otras** por la dirección (`GET`), y la responde el service worker, sin llegar al servidor. Con `POST` haría falta un service worker propio. La dirección se borra al abrirse.
14. **El aviso de Drive solo sale a quien ya había conectado**, y se puede cerrar.

## Tamaño y velocidad

| Medida | Límite | Antes | Ahora |
| --- | --- | --- | --- |
| Inicial | 250 KB | 249,0 KB | 249,0 KB |
| Total | 900 KB | 814,1 KB | 828,6 KB |
| Escribir con el formato a la vista, 100 KB y CPU 4x (p95) | 50 ms | - | 39 ms |
| Escribir sin él (p95) | 50 ms | - | 28 ms |

Para que quepa, `Ajustes` y los estilos de las propiedades se descargan al abrirlos, y varios archivos pequeños van juntos.

## Sin verificar

- El teclado de un iPhone y de un Android reales: las pruebas lo simulan cambiando `visualViewport`.
- Compartir con la aplicación instalada desde otra aplicación de Android. iOS no admite recibir texto en una aplicación web.
