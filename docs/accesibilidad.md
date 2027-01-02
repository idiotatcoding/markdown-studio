# Accesibilidad

El objetivo es el nivel AA de las [WCAG 2.2](https://www.w3.org/TR/WCAG22/). Esta página cuenta qué se ha comprobado y qué no. Es una revisión propia, no una auditoría externa ni una certificación.

## Revisión de la versión 1.0.0

Hecha el 30 de diciembre de 2026 con Chromium en Linux, en la pantalla principal y en 20 ventanas y paneles.

| Qué | Cómo | Resultado |
| --- | --- | --- |
| Reglas automáticas | axe: WCAG 2.2 A y AA, y buenas prácticas, en claro y en oscuro | Sin infracciones. axe solo detecta una parte de los problemas |
| Teclado | Recorrido con `Tab` | Se llega a los controles y se ve cuál tiene el foco. En el editor lo indica el cursor |
| Ampliación al 400 % | Pantalla de 320 x 256 px | Sin desplazamiento horizontal ni textos recortados en las ventanas |
| Espaciado del texto | El del criterio 1.4.12 | Sin textos recortados en las ventanas |
| Alto contraste del sistema | Simulado, en la pantalla principal y cuatro ventanas | Se distingue lo que está elegido |
| Lector de pantalla | Orca 46, sin voz: se ha leído el registro de lo que diría | Ver abajo |

Con Orca se ha recorrido la pantalla principal y se ha podido: abrir los comandos, recorrer los ajustes y la ventana de exportar, crear un documento y escribir en él, usar el menú `/`, buscar en todos los documentos, copiar un enlace, guardar un documento recibido, pasar diapositivas con los botones, y enviar a la papelera y borrar.

## Lo nuevo de la versión 1.1.0

`Repasar tapando`, `Para hoy`, las tarjetas de repaso y `Examen de prueba` se han comprobado con axe, con teclado, en una pantalla de 320 x 256 px, con alto contraste simulado y con Orca. El resto de la aplicación no se ha vuelto a recorrer a mano.

- Lo tapado no lo lee el lector de pantalla: dice «Tapada, 3 de 12». Al destaparlo dice el texto.
- Un lector de pantalla ya lee las fórmulas en el repaso y en la presentación.
- En alto contraste no se leía el texto de lo elegido ni de los botones principales.
- En las tarjetas, un lector de pantalla puede quedarse las teclas `1` y `2`. Los botones hacen lo mismo.

## Qué se corrigió en la versión 1.0.0

- Al abrir algunas ventanas, el lector decía «Cerrar» y no el título. Ahora el foco empieza en la ventana, en su campo o en su acción principal.
- En los comandos y las demás listas con filtro decía la primera opción y no el campo.
- «Guardado automáticamente» se repetía al cerrar cada ventana.
- Con el editor lleno se anunciaba el texto de ayuda del editor vacío.
- En alto contraste no se veía qué vista, documento u opción estaba elegido.
- Al 400 % quedaba una sola línea para escribir, y los nombres largos de las listas se cortaban.

## Qué se repite en cada cambio

Las pruebas de navegador pasan axe por la pantalla principal y por muchas de las ventanas, y comprueban el foco al abrir y cerrar ventanas, el tamaño de los botones de la cabecera, el sitio para escribir al 400 % y el alto contraste del selector de vista. El recorrido completo y el lector de pantalla se hicieron a mano para esta versión.

## Qué falta

- NVDA y JAWS en Windows, VoiceOver en macOS y iOS, y TalkBack en Android.
- Personas que usen estas ayudas a diario.

## Límites conocidos

- En el editor, `Tab` cambia la sangría. Para salir con el teclado se pulsa `Esc` y después `Tab`.
- En la presentación, el lector de pantalla puede quedarse las flechas para leer. Los botones `Anterior` y `Siguiente` hacen lo mismo.
- El contraste de un tema propio depende de los colores que se elijan.
- El PDF lo crea el navegador, y no se ha comprobado su accesibilidad.
