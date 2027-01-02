# Historial de versiones

## 1.1.0

Una versión para estudiar con los apuntes que ya tienes. Los documentos y los backups de la 1.0 se abren igual.

- **Tarjetas de repaso**: las líneas `Pregunta :: Respuesta` de un documento son tarjetas. La aplicación las pregunta de una en una, repite las que no se saben y recuerda cuándo toca volver a cada una.
- **Para hoy**: las tarjetas que toca repasar, reunidas de todos los documentos, y las que aún no se han empezado.
- **Examen de prueba**: una hoja para imprimir con preguntas al azar, sacadas de las tarjetas, y otra con las soluciones.
- **Repasar tapando**: el documento entero con las negritas tapadas. Se destapan al pulsarlas o de una en una con un botón.

También se ha corregido:

- En el repaso y en la presentación, un lector de pantalla ya lee las fórmulas.
- Con los colores de alto contraste del sistema ya se lee el texto de lo que está elegido y de los botones principales.
- Al importar archivos, una imagen que no se puede guardar ya no impide importar los documentos: aparece en el informe.
- En la presentación, un enlace interno mal codificado ya no provoca un fallo.
- Al pegar un texto largo en un ordenador lento, el editor ya no se aleja de donde está el cursor.
- En Firefox, empezar a presentar nada más escribir ya no cierra la presentación.
- En Safari, al cerrar una ventana el foco vuelve siempre a donde estaba, y al crear un documento pasa al editor.
- Después de importar un backup, el foco ya no vuelve al informe al hacer otra cosa en la ventana.

## 1.0.0

Primera versión numerada como completa.

- **Escribir**: Markdown con barra de formato, comandos con `/`, chuleta al lado, tablas por celdas y la opción de ver el formato mientras se escribe.
- **Leer**: vista previa sincronizada con tareas, notas al pie, avisos, código, fórmulas y diagramas, en cinco temas de día y de noche.
- **Organizar**: carpetas, etiquetas, favoritos, papelera, historial de versiones, enlaces entre documentos y búsqueda en todos.
- **Entregar**: PDF con portada, índice y números de página (en Chrome y Edge), página web, Markdown con sus imágenes y copia con formato.
- **Presentar**: cualquier documento a pantalla completa, por diapositivas.
- **Compartir**: un enlace o un código QR con el documento dentro, sin servidor.
- **Conservar**: guardado automático en el dispositivo, uso sin conexión, backup con contraseña opcional y sincronización opcional con Google Drive.
- **Accesibilidad**: mejoras para teclado, lector de pantalla, alto contraste y ampliación al 400 %. [Qué se ha comprobado y qué falta](docs/accesibilidad.md).
- En español y en inglés, con una guía dentro de la aplicación.

Lo que aún no se ha probado, como Google Drive con una cuenta real y los móviles reales, está en [Límites conocidos](README.md#límites-conocidos).
