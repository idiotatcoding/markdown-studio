# ADR 0010: más temas y plantillas

- Estado: aceptado. El [ADR 0011](0011-temas-propios.md) sustituye la parte de los temas
- Fecha: 2026-12-29
- Alcance: ampliación pedida por la persona responsable

## Temas

1. **Nueve temas más, 18 en total.** Claros: Solarized, Sepia, Editorial, Latte y Contrast. Oscuros: Dracula, Gruvbox, Tokyo Night y Mocha. En las listas van primero los claros y después los oscuros.
2. **Toman la paleta de los temas conocidos, con cambios.** Algunos colores originales no llegan a un contraste de 4,5:1, como el texto y los enlaces de Solarized, y se han oscurecido. Latte y Mocha son las variantes de Catppuccin.
3. **Contrast es para quien necesita el máximo contraste**: negro sobre blanco, letra más grande y bordes negros en las tablas.
4. **Las miniaturas son más bajas** (30 px en lugar de 40). La cuadrícula ocupa lo mismo que antes, enseña parte de la cuarta fila para indicar que hay más y se desplaza sola hasta el tema en uso.
5. **Una versión anterior de la aplicación muestra estos temas como Things**, sin cambiar el que tiene asignado el documento.

## Plantillas

6. **Nueve plantillas más, 12 en total**, en español e inglés con la misma estructura.
7. **`Nuevo` tiene una sola entrada para todas**, que abre una lista con buscador y una descripción de cada una. Con 12 entradas, el menú no cabría en un móvil. A cambio, las tres que ya existían quedan a un clic más.
8. **Las fechas son las del dispositivo.** Antes se usaba la de UTC, que de noche puede ser la del día siguiente o la del anterior.

## Tamaño

| Medida | Límite | Antes | Ahora |
| --- | --- | --- | --- |
| Inicial | 250 KB | 246,7 KB | 246,8 KB |
| Total | 900 KB | 790,9 KB | 795,9 KB |

El contenido de las plantillas y los colores de los temas se descargan al usarlos.
