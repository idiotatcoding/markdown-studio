# ADR 0013: barra de formato, carpetas y copiar con formato

- Estado: aceptado
- Fecha: 2026-12-29
- Alcance: mejoras del análisis de la aplicación, pedidas por la persona responsable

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

9. **Se sigue descargando la aplicación entera, también en un móvil**, como decide el [ADR 0005](0005-pwa-y-rendimiento.md). Se probó a guardar allí solo lo básico, 0,6 MB comprimidos en lugar de 3, y el resto con wifi o al usarlo. La persona responsable prefirió la experiencia completa sin conexión, aunque gaste más datos.

## Tamaño

| Medida | Límite | Antes | Ahora |
| --- | --- | --- | --- |
| Inicial | 250 KB | 247,1 KB | 249,0 KB |
| Total | 900 KB | 803,9 KB | 814,1 KB |

Para que quepa, `Accesibilidad` y `Acerca de` se descargan al abrirlas, y el archivo de iconos inicial ya no lleva los de otras ventanas. Queda 1 KB inicial.

## Sin verificar

- Pegar en Word, Google Docs, Gmail y Outlook reales. Las pruebas comprueban lo que queda en el portapapeles de Chromium.
- El diálogo de compartir de Android y de iOS: las pruebas lo simulan.
