# ADR 0020: examen de prueba

Estado: aceptado. Fecha: 1 de enero de 2027.

## Contexto

Las tarjetas sirven para estudiar en la pantalla. En clase hace falta también papel: un examen de prueba para hacerse en casa o para repartir.

## Decisiones

- **Las preguntas salen de las tarjetas** de los documentos elegidos. Empieza marcado el que está abierto.
- **Al azar y en otro orden cada vez**: imprimir de nuevo da otro modelo sin ninguna opción más.
- **Las soluciones van en otra hoja, con los mismos números**, para poder repartir solo las preguntas.
- **Los renglones dependen de lo larga que es la respuesta**, entre 2 y 8. Eso da una pista, pero un hueco igual para todas no sirve ni para un año ni para una definición.
- **Una pregunta no se parte entre dos páginas.**
- **Se imprime como el PDF de un documento**, con la letra y los colores de su tema, pero sin su composición: algunos temas usan columnas que no dejan sitio para escribir.
- **Hacer el examen no cambia el progreso de las tarjetas**: la aplicación no sabe qué se ha contestado en el papel.

## Alternativas descartadas

- **Contestar en la pantalla y corregirlo**: una tilde o un sinónimo darían por mala una respuesta buena.
- **Preguntas de elegir entre varias**: las respuestas de otras tarjetas suelen ser opciones absurdas.

## Consecuencias

- No se puede repetir el mismo examen: hay que guardar el PDF.
- La carga inicial queda en 249 KB y el total en 879 KB, con límites de 250 y 900.
