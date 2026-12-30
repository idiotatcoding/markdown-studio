# ADR 0012: sitio para la lista, nombre del documento y corrector

- Estado: aceptado
- Fecha: 2026-12-29
- Alcance: tres mejoras pedidas por la persona responsable tras un análisis de la aplicación. Cambia los accesos de la barra lateral y la cabecera que describe la [especificación original](https://github.com/idiotatcoding/markdown-studio/blob/v1.0.0/prompt-markdown-studio.md)

## Lista de documentos

Con muchos documentos y etiquetas, la lista se quedaba en su altura mínima: dos documentos a la vista.

1. **`Diagnóstico`, `Accesibilidad` y `Acerca de` pasan a `Ajustes`.** Se usan poco y siguen en la paleta de comandos.
2. **Las miniaturas de los temas empiezan plegadas**, sea cual sea la altura. En escritorio el tema también se elige en la cabecera. Ya no se piden al arrancar las fuentes de los cinco temas.
3. **El botón `Papelera` aparece cuando hay algo en ella.** Vacía, sigue en el selector.
4. **Con 800 px de alto o menos, las etiquetas van en una línea** que se desplaza.

Altura de la lista con 41 documentos y 12 etiquetas:

| Ventana | Antes | Ahora |
| --- | --- | --- |
| 1440 x 900 | 92 px | 400 px |
| 1280 x 720 | 92 px | 236 px |

## Nombre del documento

5. **La cabecera muestra el nombre y la carpeta del documento abierto**, en lugar del nombre y el lema de la aplicación. Es el `h1` de la página, y al pulsarlo se abre `Renombrar`. En la papelera es solo texto.
6. **En un móvil no se muestra el logo**, para que quepa el nombre.
7. **Si el navegador no deja guardar no hay documento**, y se ve el nombre de la aplicación, como antes.

## Corrector

8. **Es el del navegador, y está activado al empezar.** CodeMirror lo desactiva porque está pensado para código. Se cambia en `Ajustes`.
9. **No revisa código, direcciones ni etiquetas HTML.**
10. **En iPhone y iPad solo se activan la autocorrección y las mayúsculas del teclado**, sin subrayar las faltas. En iOS, `spellcheck` activa también las comillas tipográficas, y con ellas los guiones, que estropearían el código, las propiedades y los separadores `---`.

## Sin verificar

- El subrayado de las faltas en cada navegador: depende de los diccionarios instalados. Las pruebas comprueban los atributos.
- El teclado de un iPhone, un iPad o un Android reales.
