# ADR 0011: cinco temas propios

- Estado: aceptado
- Fecha: 2026-12-29
- Alcance: revisión de todos los temas, pedida por la persona responsable. Sustituye la parte de los temas del [ADR 0010](0010-mas-temas-y-plantillas.md)

## Valoración de los 18 temas anteriores

Se miró si cada uno tenía una idea propia, una estructura distinta, una paleta original y una tipografía elegida para él. Ninguno cumplía las cuatro.

| Temas | Qué son | Por qué no llegan |
| --- | --- | --- |
| GitHub, Notion, Things | Aspecto de otros productos | Copias, también en el nombre |
| Nord, Dracula, Gruvbox, Tokyo Night, Solarized, Flexoki, Latte, Mocha | Paletas conocidas de editores de código | Son de otros autores y solo cambian el color |
| Minimal, Dark, Contrast | Ajustes neutros | Correctos, sin nada que los distinga |
| Academic, Typewriter, Sepia, Editorial | Un género de documento | La idea se quedaba en la fuente del sistema y el fondo |

El límite era del propio sistema de temas: nueve colores, fuentes del sistema y tres adornos para los `H2`. Con eso, todos tenían la misma estructura.

## Los cinco

Hubo una primera propuesta (Andén, Rúbrica, Bitono, Cianotipo y Revelado) que se descartó por recargada y no llegó a publicarse. Los definitivos son minimalistas, parten de tradiciones conocidas sin copiarlas y se eligieron sobre una vista previa, con variantes, antes de escribir código.

| Tema | Idea | Lo que lo identifica |
| --- | --- | --- |
| Cuaderno suizo | Tipografía suiza | Títulos colgados en una columna estrecha, texto en la ancha, una familia y un rojo. Es el de por defecto |
| Grotesco | Cartel de grotesca condensada | Titular enorme, texto con remates, filetes gruesos y una sola tinta sobre gris |
| Mínimo | Solo tipografía | Tamaño, finura y aire: ni un filete ni un color. Las cifras son el titular |
| Imprenta | Periódico | Cabecera entre filetes, entradilla en cursiva y texto justificado en dos columnas |
| Alternativo | Fanzine fotocopiado | Titulares recortados y torcidos, citas a rotulador, máquina de escribir y fluorescente |

## Decisiones

1. **Un tema puede tener estructura** (`design`), una hoja de estilos en `themes/designs`. Es opcional: los temas propios que ya existían no cambian. En el editor de temas se elige de cuál de las cinco parte.
2. **Cada tema tiene dos paletas**, de día y de noche (`night`), y sigue el tema claro u oscuro de la aplicación. Antes eran independientes. Un tema propio conserva las dos hasta que se le cambia un color; desde entonces tiene una. El PDF y el `.html` van siempre de día.
3. **Se escribe con el tema.** La zona de escritura toma la letra, el papel y la tinta del documento, con renglones de 540 px. Las marcas de Markdown van en gris, las tablas y el código con letra de ancho fijo, y se quitan los números de línea y el recuadro del foco: lo indica el cursor. Se descarga aparte para no cargar el arranque.
4. **La estructura depende del ancho del panel, no de la pantalla.** Las dos columnas de Imprenta y la retícula de Cuaderno suizo pasan a una si no caben.
5. **En Imprenta solo el texto seguido va en columnas.** Títulos, listas, tablas, código y citas ocupan todo el ancho, para no partirlos. El scroll sincronizado cuenta cada grupo de párrafos como uno, porque en la segunda columna se vuelve a subir.
6. **Las fuentes van con la aplicación.** Son 20 archivos con licencia abierta. El navegador solo pide las del tema en uso, y todas quedan guardadas para trabajar sin conexión. Cubren los idiomas de Europa occidental; las demás letras usan la fuente del sistema. La del tema por defecto se pide al abrir la página: si llegara después, movería el texto (CLS de 0,19 en móvil sin ello, 0 con ello).
7. **El `.html` lleva dentro las fuentes que usa el documento**, entre 150 y 550 KB más. Si no se pueden leer, se exporta igual con las del sistema.
8. **El código, los avisos y los diagramas van con la tinta del tema**, ajustados a un contraste de 4,5:1.
9. **Los temas retirados tienen sucesor.** Sus documentos se ven con el más parecido y conservan su `temaId`. Minimal era el de por defecto, así que pasa al nuevo de por defecto.
10. **Las miniaturas son el tema de verdad**, reducido a la cuarta parte.

| Retirados | Sucesor |
| --- | --- |
| Minimal, GitHub, Notion, Latte, Dark, Nord, Mocha | Cuaderno suizo |
| Contrast, Dracula, Gruvbox, Tokyo Night | Grotesco |
| Things | Mínimo |
| Academic, Flexoki, Solarized, Sepia, Editorial | Imprenta |
| Typewriter | Alternativo |

## Límites conocidos

- El PDF se ha comprobado en Chromium. La retícula de Cuaderno suizo depende de que el navegador sepa partir una cuadrícula entre páginas.
- En el PDF de Imprenta no hay línea entre columnas: Chromium la pinta también sobre las tablas.

## Tamaño

| Medida | Límite | Antes | Ahora |
| --- | --- | --- | --- |
| Inicial | 250 KB | 246,8 KB | 246,9 KB |
| Total | 900 KB | 795,9 KB | 803,6 KB |

Las fuentes de los temas, unos 0,8 MB, no cuentan en estos límites, igual que las de KaTeX. Escribir en un documento de 600 secciones no produce tareas largas con ningún tema, igual que antes.
