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

| Tema | Idea | Lo que lo identifica | Para qué |
| --- | --- | --- | --- |
| Andén | Señalización del metro | Título en placa esmaltada, línea continua y una estación por sección, código en el panel de horarios | El de diario y el de por defecto |
| Rúbrica | Imprenta del siglo XVI | Letra capitular, calderones y adornos en bermellón, tablas con filetes | Textos largos |
| Bitono | Risografía | Dos tintas, título fuera de registro, tramas de puntos y marcas de corte | Propuestas y textos con carácter |
| Cianotipo | Copia de un plano | Papel milimetrado, título en su cajetín, secciones acotadas | Documentación técnica |
| Revelado | Cuarto oscuro | Luz roja, película perforada y lápiz graso, sin azules | Escribir de noche |

## Decisiones

1. **Un tema puede tener estructura** (`design`), una hoja de estilos en `themes/designs`. Es opcional: los temas propios que ya existían no cambian. En el editor de temas se elige de cuál de las cinco parte.
2. **Los adornos son CSS y dibujos vectoriales hechos para cada tema.** Toman los colores del tema, así que cambian con él, y no añaden nada al texto que oye un lector de pantalla.
3. **Las fuentes van con la aplicación.** Son 17 archivos con licencia abierta. El navegador solo pide las del tema en uso, y todas quedan guardadas para trabajar sin conexión. Cubren los idiomas de Europa occidental; las demás letras usan la fuente del sistema.
4. **El `.html` lleva dentro las fuentes que usa el documento**, entre 100 y 250 KB más. Si no se pueden leer, se exporta igual con las del sistema.
5. **Cada tema tiene su paleta para el código, los avisos y los diagramas.** Se sigue ajustando a un contraste de 4,5:1.
6. **Los temas retirados tienen sucesor.** Sus documentos se ven con el más parecido y conservan su `temaId`. Una versión anterior de la aplicación los muestra como antes.
7. **Las miniaturas son el tema de verdad**, reducido a la cuarta parte.

| Retirados | Sucesor |
| --- | --- |
| Minimal, GitHub, Notion, Things, Latte, Contrast | Andén |
| Academic, Typewriter, Flexoki, Solarized, Sepia, Editorial | Rúbrica |
| Nord, Tokyo Night, Dark | Cianotipo |
| Dracula, Gruvbox, Mocha | Revelado |

## Tamaño

| Medida | Límite | Antes | Ahora |
| --- | --- | --- | --- |
| Inicial | 250 KB | 246,8 KB | 246,8 KB |
| Total | 900 KB | 795,9 KB | 802,0 KB |

Las fuentes de los temas, unos 0,5 MB, no cuentan en estos límites, igual que las de KaTeX.
