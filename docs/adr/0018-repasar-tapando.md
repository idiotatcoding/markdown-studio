# ADR 0018: repasar tapando

Estado: aceptado. Fecha: 30 de diciembre de 2026.

## Contexto

Las tarjetas (ADR 0017) piden escribir preguntas. La mayoría de los apuntes ya marcan en negrita lo que hay que saber, y taparlo con la mano es una forma muy conocida de estudiar.

## Decisiones

- **Se tapa la negrita, sin sintaxis nueva**: cualquier documento sirve sin prepararlo, y sigue siendo Markdown corriente.
- **No se tapan los títulos ni los enlaces**: sin los títulos no se sabe de qué va cada parte, y un enlace ya hace otra cosa al pulsarlo.
- **El documento entero, no una lista de huecos**: lo que rodea al texto es la pista.
- **Cada texto es un `span` con papel de botón**, no un `<button>`, que no se puede partir entre dos líneas. Tapado se llama «Tapada, 3 de 12», y destapado, lo que dice.
- **Tapado con `visibility: hidden`**: no lo leen los lectores de pantalla ni lo encuentra la búsqueda del navegador, y al destaparlo no se mueve nada.
- **`Destapar la siguiente` va en dos pasos si está lejos**: primero lleva hasta ella, tapada, y luego la destapa. Si no, se vería la respuesta antes de leer la frase.
- **El botón está junto a `Presentar`**: es otra forma de ver el documento, y no depende de que haya tarjetas.
- **El contenido es el de la exportación**, con las fórmulas también en MathML para los lectores de pantalla (`screen`). Se aplica a las tarjetas y a la presentación, que no lo tenían.

## Alternativas descartadas

- **La sintaxis `==texto==`**: obliga a preparar los apuntes, y muchos editores no la entienden.
- **Escribir la respuesta y corregirla**: una tilde o un sinónimo la darían por mala.
- **Guardar qué se ha acertado**: para eso están las tarjetas. Aquí se empieza de cero cada vez.

## Consecuencias

- El tamaño del hueco da una pista sobre lo que falta.
- Unos apuntes con párrafos enteros en negrita sirven de poco: hay que marcar solo lo importante.
- La carga inicial queda en 249 KB y el total en 871 KB, con límites de 250 y 900.
