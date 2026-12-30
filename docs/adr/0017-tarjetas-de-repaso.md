# ADR 0017: tarjetas de repaso

Estado: aceptado. Fecha: 30 de diciembre de 2026.

## Contexto

Los apuntes se escriben y no se vuelven a mirar. Se quería que el mismo documento sirviera para estudiar, sin cuentas, sin servidor y sin otra aplicación.

## Decisiones

- **Una tarjeta es una línea del documento**: `Pregunta :: Respuesta`, con espacios a los lados. Es la sintaxis de los complementos de repaso más conocidos de Obsidian. El archivo sigue siendo Markdown y se entiende en cualquier editor.
- **Qué no es una tarjeta**: `std::vector`, lo que va dentro de código, de negrita o de un enlace, los encabezados, las tareas y las tablas. `\::` deja los dos puntos como están. En un párrafo solo cuenta si empieza por una tarjeta, y una línea sin separador sigue la respuesta anterior.
- **En el HTML son una lista de definiciones** (`dl`), que un lector de pantalla y Word entienden sin ayuda.
- **El repaso usa el contenido de la exportación**, como la presentación: llega saneado y con las fórmulas y las imágenes listas.
- **Calendario de Leitner**: una tarjeta que se sabe vuelve a los 1, 3, 7, 15, 30, 60 y 120 días. Una que no se sabe empieza de nuevo y se repite en el mismo repaso. Los días son los del dispositivo y cambian a medianoche.
- **Dos respuestas, no cuatro**: «La sabía» o «No la sabía». Graduar la dificultad exige explicarla.
- **Saber una tarjeta antes de que toque no la aleja más**: acertarla al rato no demuestra que se vaya a recordar un mes.
- **El progreso va por documento y por la suma SHA-256 de la pregunta.** Corregir la respuesta no lo pierde. Cambiar la pregunta sí, porque es otra tarjeta.
- **Se guarda en `meta`**, sin cambiar la versión de la base de datos, y se borra con el documento. El backup lo incluye y al importarlo gana el último repaso de cada tarjeta. Una versión anterior de la aplicación importa ese backup sin las tarjetas.

## Alternativas descartadas

- **Guardar el progreso en el propio documento**, como hacen otros: llenaría los apuntes de fechas, y al repartirlos viajaría el progreso de otra persona.
- **Un algoritmo ajustado a cada persona**, como SM-2 o FSRS: necesita más respuestas y mucho más uso para notarse.
- **Una ventana con el marco de las demás**: en un móvil no deja sitio para la tarjeta.

## Consecuencias

- El progreso no pasa por Google Drive, y no cuenta como un cambio en el recordatorio de backup.
- No hay avisos cuando toca repasar: hay que abrir el documento.
- Un documento que ya tuviera ` :: ` en una línea la verá como tarjeta.
- La carga inicial queda en 248 KB y el total en 866 KB, con límites de 250 y 900.
