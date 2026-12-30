# ADR 0016: compartir con un enlace

Estado: aceptado. Fecha: 30 de diciembre de 2026.

## Contexto

Para repartir un ejercicio había que exportar un archivo, enviarlo e importarlo. La aplicación no tiene servidor ni cuentas.

## Decisiones

- **El documento va dentro del enlace**, detrás de `#doc=`. El navegador no envía esa parte al pedir la página. Quien tenga el enlace, o la aplicación por la que se envíe, sí puede leerlo, y la ventana lo avisa.
- **Formato**: JSON con el nombre, el texto y el tema, comprimido con `deflate` y en base64 para direcciones. `deflate` lleva una suma de comprobación: un enlace cortado se detecta en lugar de abrir medio documento.
- **Límites**: a partir de 8.000 caracteres se avisa de que algunas aplicaciones los cortan, y por encima de 60.000 se propone enviar el archivo. Son valores prudentes, no medidos en cada aplicación. Con los textos de este repositorio caben unas 2.200 palabras en 8.000 caracteres.
- **Al abrirlo se pregunta antes de guardar.** Lo que trae se trata como texto ajeno: el nombre se limpia, el tema tiene que ser de los de serie, lo descomprimido no puede pasar de 2 MB y el HTML se sanea como el de cualquier documento.
- **Abrirlo dos veces lleva a la misma copia.** Se recuerda en `localStorage` qué copia salió de cada enlace, por su suma SHA-256.
- **Código QR** hasta 1.200 caracteres, unas 250 palabras, para que los cuadros no sean demasiado pequeños. Lo genera [uqr](https://github.com/unjs/uqr) (MIT, sin dependencias). Siempre es negro sobre blanco.
- **Las imágenes no van en el enlace.** La ventana lo avisa y propone exportar con ellas.
- **La guía es un documento más.** El mismo archivo se lee en el repositorio y se abre desde la aplicación, y una prueba comprueba que nombra los botones como la interfaz.

## Alternativas descartadas

- **Un servicio que guarde o acorte enlaces**: necesitaría servidor.
- **Guardar al abrir, sin preguntar**: cualquier página podría llenar la lista de documentos.
- **Llevar imágenes pequeñas en el enlace**: harían enlaces demasiado largos.

## Consecuencias

- Un cambio posterior no llega a quien ya tiene la copia.
- La carga inicial queda en 248 KB y el total en 860 KB, con límites de 250 y 900.
- No se ha probado a escanear el código con un móvil real: se ha leído con un programa, a partir de capturas de pantalla.
