# ADR 0019: Para hoy

Estado: aceptado. Fecha: 30 de diciembre de 2026.

## Contexto

Cada documento sabe qué tarjetas tocan (ADR 0017), pero había que abrirlos uno a uno para enterarse. Con varias asignaturas, eso acaba en no repasar.

## Decisiones

- **`Para hoy` solo cuenta las tarjetas empezadas**. Las nuevas van aparte, en `Sin empezar`: si no, el primer día saldrían cientos y nunca se terminaría.
- **Un solo repaso con todas**, las que más llevan esperando primero. Encima de cada una se ve de qué documento sale. También se puede elegir un documento.
- **Al terminar se vuelve a la lista**, con lo que queda.
- **Las preguntas se buscan en el worker** y se recuerdan por la versión de cada texto: al volver a abrir la ventana solo se leen los documentos que han cambiado.
- **Para repasar solo se dibujan los bloques con tarjetas** (`cardsOnly`), y como mucho tres documentos a la vez.
- **Un documento que falla no impide repasar los demás**: se dice cuál es.
- **Está también en la barra lateral de escritorio**: no depende del documento abierto.

## Alternativas descartadas

- **Un número junto a `Para hoy`**: obliga a leer todos los documentos al arrancar. Se puede añadir si se echa en falta.
- **Avisos del sistema**: sin servidor solo llegan con la aplicación abierta.
- **Rachas y puntos**: premian abrir la aplicación, no aprender.

## Consecuencias

- Todas se ven con el tema del documento abierto, aunque salgan de otro.
- Los documentos de la papelera no cuentan.
- La carga inicial queda en 249 KB y el total en 875 KB, con límites de 250 y 900.
