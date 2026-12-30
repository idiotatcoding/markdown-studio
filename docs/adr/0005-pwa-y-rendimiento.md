# ADR 0005: instalación, uso sin conexión y rendimiento

- Estado: aceptado
- Fecha: 2026-12-29
- Alcance: Fase 5 de la [especificación original](https://github.com/idiotatcoding/markdown-studio/blob/v1.0.0/prompt-markdown-studio.md)

## Instalación y uso sin conexión

1. **`vite-plugin-pwa` solo se toca en `pwa.config.ts`.** Genera el manifest y `sw.js` con Workbox. El registro y el aviso son propios (`src/pwa`), sin `workbox-window`: había que guardar el texto antes de recargar y su recarga automática no lo permite.
2. **Se guarda la aplicación entera**, unos 5,3 MB sin comprimir, también los lenguajes, KaTeX y Mermaid. Si se guardara solo lo usado, sin conexión fallaría lo que aún no se hubiera abierto. Se descarga después de la carga.
3. **Nada de otros servidores se guarda en caché**, tampoco de Google. Las imágenes de internet de un documento no se ven sin conexión.
4. **Actualizar lo decide la persona.** Antes se guarda el texto y, si no se puede, no se actualiza. Una versión aceptada en una pestaña recarga las que están ocultas; las que están a la vista muestran el aviso.
5. **Una ventana que sigue abierta busca versiones nuevas** al volver a ella, como mucho una vez por hora.
6. **"Abrir con" copia el archivo en la bóveda** y avisa de que el original no cambia. Si ya hay un documento con el mismo nombre y el mismo texto, abre ese. Los archivos llegan a la ventana ya abierta, sin recargarla.

## Diagnóstico

7. **El registro solo está en memoria**, con los últimos 200 tiempos y 100 fallos. De un error se guarda el tipo, nunca el mensaje, que podría llevar texto o direcciones.
8. **El archivo de diagnóstico** contiene lo que muestra la ventana, el registro y la versión del navegador.

## Rendimiento

9. **El texto del editor se compone solo cuando alguien lo pide**, no en cada tecla.
10. **Con más de 20.000 caracteres, la vista previa y las estadísticas esperan a una pausa** de 200 ms, o a 1 s si no se deja de escribir. Con textos cortos siguen siendo inmediatas.
11. **Los bloques de la vista previa que no se ven no se calculan** (`content-visibility: auto`). Su altura es una estimación hasta que se acercan, así que el scroll sincronizado se vuelve a alinear durante tres fotogramas. Si en ese momento la persona salta en el otro panel, gana su salto.

### Latencia al escribir

Documento de 100 KB, 80 pulsaciones, Chromium en el contenedor de desarrollo. Es la tarea completa del hilo principal que atiende la tecla. Tres mediciones de cada versión con el mismo programa, `npm run measure:typing`; con la CPU a 2x, solo una.

| Vista | CPU | Antes, p95 | Ahora, p95 | Objetivo |
| --- | --- | --- | --- | --- |
| Dividido | 4x | 81 a 92 ms | 35 a 38 ms | 50 ms |
| Editor | 4x | 35 a 40 ms | 33 a 38 ms | 50 ms |
| Dividido | 2x | sin medir | 22 ms | |
| Editor | 2x | sin medir | 17 ms | |

En vista Editor la mejora está dentro de la variación entre mediciones. La medida incluye el diseño y el pintado que caen en la misma tarea, así que no es comparable con las cifras de los ADR 0002 y 0003.

**El objetivo original, 16 ms, no parece alcanzable con CodeMirror en este entorno.** En el mismo contenedor, un CodeMirror sin ninguna extensión, con el mismo documento, tarda 17 ms (p95, una medición de 60 pulsaciones). El tamaño apenas influye ya: con 1,5 KB, la mediana es de 18 ms, y con 100 KB, de 21 ms. Lo que queda es el coste de cada tecla en el navegador, en CodeMirror y en el análisis de Markdown.

**Decisión de la persona responsable (2026-12-29):** el objetivo pasa de 16 a 50 ms de p95, con el mismo documento de 100 KB y CPU 4x. Las dos vistas lo cumplen.

## Presupuesto

| Medida | Límite | Fase 4 | Fase 5 |
| --- | --- | --- | --- |
| Inicial | 250 KB | 243,5 KB | 244,8 KB |
| Total | 900 KB | 835,1 KB | 850,2 KB |

El total incluye ahora `sw.js` (10,9 KB). Quedan 5,2 KB iniciales para la Fase 6.

## Dependencias

- **`vite-plugin-pwa` 2.0.0**, compatible con Vite 8. `npm audit` da cuatro avisos moderados en `glob` y `minimatch`, que usa `workbox-build` al compilar. No llegan a la aplicación: `npm audit --omit=dev` sale limpio. Resuelto en el [ADR 0008](0008-correcciones-tras-la-revision.md).

## Sin verificar

- La instalación real y "Abrir con" desde el sistema operativo. Chromium acepta el manifest sin errores y la entrega de archivos se ha probado simulando `launchQueue`.
- El uso sin conexión en Firefox, Safari, Android y iOS.
