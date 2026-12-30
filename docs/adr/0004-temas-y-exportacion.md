# ADR 0004: temas y exportación

- Estado: aceptado
- Fecha: 2026-12-29
- Alcance: Fase 4 de la [especificación original](https://github.com/idiotatcoding/markdown-studio/blob/v1.0.0/prompt-markdown-studio.md)

## Temas

1. **Un tema son variables de CSS sobre el panel de la vista previa.** Redefinen las de la aplicación dentro de él, así que sus botones y su foco también siguen al documento. El mismo juego de variables sirve para la impresión y el `.html`.
2. **El tema del documento no depende del de la aplicación.** Con la aplicación en oscuro, un documento con Things se ve sobre fondo blanco. Es lo que pide la especificación.
3. **Los colores que el tema no define se calculan** (texto secundario, avisos, sintaxis del código) y se ajustan hasta un contraste de 4,5:1 con su fondo. Los que elige la persona no se tocan: el editor avisa si se leen mal.
4. **Todo valor se normaliza al validar.** Los colores pasan a `#rrggbb` y las fuentes son listas de nombres sin funciones. Así ningún tema importado puede inyectar CSS. No se admiten colores con transparencia, porque no se podría calcular su contraste.
5. **Se añade `headingStyle`** al tema: barra lateral, línea inferior o nada en los `H2`. Si falta al importar, no hay adorno.
6. **Los temas de serie no se editan.** Guardar uno crea un tema propio. Los cambios sin guardar se conservan mientras la pestaña siga abierta.
7. **Al eliminar un tema, sus documentos se ven con Things** y conservan el `temaId`: si el tema vuelve con un backup, lo recuperan.
8. **La suma del archivo JSON** es el SHA-256 de `JSON.stringify(theme)`. Si no coincide, no se importa. Importar crea siempre un tema nuevo.
9. **El backup ya importa los temas.** Con el mismo `id` y otros valores se conservan los dos, y los documentos importados usan el suyo.
10. **Las miniaturas van en una sección plegable**, abierta solo con 900 px de alto o más. En pantallas más bajas dejarían sin sitio a la lista de documentos.

## Exportación

11. **Se exporta lo que hay en el editor**, aunque aún no se haya guardado.
12. **El `.html` pasa por el mismo worker y el mismo saneado** que la vista previa y se construye con nodos, sin volver a interpretar texto como HTML. Lleva una CSP que impide cualquier script.
13. **Las fórmulas del `.html` son MathML**: no necesitan las fuentes de KaTeX, unos 260 KB en total. En el PDF sí se usa KaTeX.
14. **Las imágenes del dispositivo se incrustan; las de internet, no.** Descargarlas exigiría abrir la CSP de la aplicación a cualquier servidor. La ventana avisa de cuántas quedan fuera.
15. **El PDF se imprime desde la propia página**, con el resto oculto, y no desde un marco: en algunos móviles el marco imprimiría la aplicación. El contenido se retira cuando la persona vuelve a usar la página, porque en móvil `print()` termina antes de que se dibuje.
16. **El PDF conserva los colores del tema**, también el fondo de los oscuros.
17. **En tablet y móvil, `Exportar` está en el menú lateral**: en la cabecera no cabe.

## Presupuesto

| Medida | Límite | Fase 3 | Fase 4 |
| --- | --- | --- | --- |
| Inicial | 250 KB | 241,8 KB | 243,5 KB |
| Total | 900 KB | 814,6 KB | 835,1 KB |

En la carga inicial solo están los nombres de los temas, el selector y el botón de exportar. Quedan 6,5 KB para las fases 5 y 6. Sigue disponible lo que se anotó en el ADR 0003: separar el idioma que no se usa y los estilos de las ventanas.

## Lighthouse

Contenedor de desarrollo, tres mediciones por versión. El bloqueo al arrancar en móvil es de 80 a 118 ms, igual que antes de esta fase (87 a 116 ms). En escritorio es 0.

## Sin verificar

- La cabecera y "Página X de Y" se han comprobado en Chromium. Otros navegadores pueden no mostrarlas.
- La impresión en Firefox, Safari, Android y iOS reales.
