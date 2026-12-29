# ADR 0013: barra de formato, carpetas, copiar con formato y descarga en el móvil

- Estado: aceptado
- Fecha: 2026-12-29
- Alcance: cuatro mejoras del análisis de la aplicación, pedidas por la persona responsable. Cambia la copia sin conexión del [ADR 0005](0005-pwa-y-rendimiento.md)

## Barra de formato

1. **Los seis títulos están en un menú, y las dos formas de insertar una imagen, en otro.** Delante va lo que más se usa. En un móvil de 412 px se ven, sin desplazar la barra, encabezados, negrita, cursiva, las tres listas, enlace e imagen. Antes, seis de los ocho botones visibles eran títulos.

## Lista de documentos

2. **Las carpetas se ven como un árbol**, desplegado al empezar. Es una lista con sangría y botones que se pliegan, no un `tree` de ARIA: se recorre con el tabulador, como el resto de la barra. Sigue montando solo las filas visibles.
3. **El orden, las carpetas plegadas y la vista sin árbol se recuerdan en cada dispositivo**, con las demás preferencias.
4. **Una carpeta es solo la ruta de sus documentos**: no hay carpetas vacías. Cambiarle el nombre cambia la ruta de todos, también la de los que están en la papelera. Si ya existe otra con ese nombre, se juntan.
5. **Mover o renombrar varios es una sola transacción.** Los nombres que se repetirían llevan un número, y los enlaces `[[...]]` se actualizan una vez, al final.

## Copiar y compartir

6. **`Copiar con formato` deja HTML y Markdown en el portapapeles.** El HTML lleva el aspecto en cada elemento, porque los correos y Word descartan las hojas de estilo. No lleva el tema: manda la letra del destino.
7. **Los diagramas se copian como imagen y las fórmulas, en su código.** Casi ningún editor acepta SVG ni MathML pegados.
8. **`Compartir` usa el diálogo del sistema**, con el formato elegido. Solo aparece si el navegador lo admite. Chrome no comparte archivos `.md`: en su lugar va el texto. Un PDF no se puede compartir, porque lo crea la impresión del navegador.

## Descarga para usar sin conexión

9. **El service worker solo guarda al instalarse lo que hace falta siempre**: 0,6 MB comprimidos en lugar de 3 MB. Aparte quedan los lenguajes del código, KaTeX, Mermaid y las fuentes de los otros temas (`extras.config.ts`).
10. **En un ordenador, el resto se descarga después, como antes.** En una pantalla táctil, solo si el navegador dice que hay wifi. Safari no lo dice: allí se guarda lo que se usa y `Ajustes` ofrece `Descargar todo`. Con el ahorro de datos activado no se descarga nada por adelantado.
11. **Al cambiar de versión se vuelve a descargar lo que ya se usaba**, y si se pidió todo, todo.
12. **Las descargas se paran antes de activar una versión nueva.** Con ellas en marcha, Chromium dejaba activa la versión anterior sin límite de tiempo: en las pruebas, 4 de cada 6 actualizaciones. Parándolas, ninguna de 9.

**Contrapartida:** en un móvil sin wifi, un diagrama, una fórmula o un lenguaje que no se haya usado nunca no se ve sin conexión hasta que se descargue. Se muestra su código.

## Tamaño

| Medida | Límite | Antes | Ahora |
| --- | --- | --- | --- |
| Inicial | 250 KB | 247,1 KB | 249,2 KB |
| Total | 900 KB | 803,9 KB | 812,3 KB |

Para que quepa, `Accesibilidad` y `Acerca de` se descargan al abrirlas, y el archivo de iconos inicial ya no lleva los de otras ventanas. Quedan 0,8 KB iniciales.

## Sin verificar

- Pegar en Word, Google Docs, Gmail y Outlook reales. Las pruebas comprueban lo que queda en el portapapeles de Chromium.
- El diálogo de compartir de Android y de iOS: las pruebas lo simulan.
- La detección de wifi en un Android real.
