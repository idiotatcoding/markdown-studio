import type { Templates } from './templates';
import { monday, today } from './templateDates';

export const es: Templates = {
  guide: () => `# Guía de sintaxis

## Texto

**Negrita**, *cursiva*, ~~tachado~~, \`código\` y [un enlace](https://commonmark.org).
Una frase con nota al pie[^1].

[^1]: El texto de la nota aparece al final.

## Listas

- Un elemento
    - Otro dentro
1. Primero
2. Segundo

- [x] Tarea hecha
- [ ] Tarea pendiente

## Citas y avisos

> Una cita.

> [!TIP]
> También existen NOTE, IMPORTANT, WARNING y CAUTION.

## Tabla

| Izquierda | Centro | Derecha |
| :-------- | :----: | ------: |
| a         |   b    |       c |

## Código

\`\`\`js
const saludo = 'Hola';
\`\`\`

## Fórmulas y diagramas

La fórmula $E = mc^2$ va en la línea y esta, en su propio bloque:

$$
\\int_0^1 x^2 \\, dx = \\frac{1}{3}
$$

\`\`\`mermaid
flowchart LR
  A[Escribir] --> B[Revisar]
\`\`\`
`,
  blog: () => `---
title: "Título del artículo"
description: "Resumen en una frase."
pubDate: ${today()}
tags: []
draft: true
---

Presenta el tema y lo que aprenderá quien lo lea.

## Primera sección

Desarrolla la idea principal.

## Conclusión

Resume lo importante.
`,
  readme: () => `# Nombre del proyecto

Qué hace y para quién, en una frase.

## Instalación

\`\`\`sh
npm install
\`\`\`

## Uso

\`\`\`sh
npm start
\`\`\`

## Contribuir

Abre una incidencia antes de proponer un cambio grande.

## Licencia

MIT
`,
  meeting: () => `# Acta de reunión

- **Fecha:** ${today()}
- **Asistentes:**
- **Objetivo:**

## Temas

1. Primer tema
2. Segundo tema

## Notas

Lo importante de cada tema, en pocas frases.

## Decisiones

- Qué se ha decidido y por qué.

## Tareas

| Tarea | Responsable | Fecha límite |
| :---- | :---------- | :----------- |
|       |             |              |

## Próxima reunión

Fecha y temas pendientes.
`,
  week: () => `# Semana del ${monday()}

## Prioridades

1. Lo que no puede quedar sin hacer
2. Lo siguiente más importante
3. Si queda tiempo

## Lunes

- [ ] Tarea

## Martes

- [ ] Tarea

## Miércoles

- [ ] Tarea

## Jueves

- [ ] Tarea

## Viernes

- [ ] Tarea

## Fin de semana

- [ ] Tarea

## Repaso

- **Qué ha ido bien:**
- **Qué cambiaría:**
- **Qué pasa a la semana que viene:**
`,
  project: () => `# Plan del proyecto

> [!NOTE]
> Resume en dos frases qué se quiere conseguir y para quién.

## Objetivos

- Un resultado que se pueda medir.

## Alcance

**Incluye:**

- Lo que se va a hacer.

**No incluye:**

- Lo que queda fuera, para evitar malentendidos.

## Fases

| Fase        | Resultado | Fecha |
| :---------- | :-------- | :---- |
| Preparación |           |       |
| Desarrollo  |           |       |
| Entrega     |           |       |

## Tareas

- [ ] Primera tarea
- [ ] Segunda tarea

## Riesgos

| Riesgo | Probabilidad | Impacto | Qué hacer |
| :----- | :----------: | :-----: | :-------- |
|        |    Media     |  Alto   |           |

## Preguntas abiertas

- Lo que falta por decidir y quién lo decide.
`,
  study: () => `# Apuntes

- **Asignatura:**
- **Tema:**
- **Fecha:** ${today()}

## Ideas clave

- La idea principal, con tus palabras.

## Conceptos

| Concepto | Definición | Ejemplo |
| :------- | :--------- | :------ |
|          |            |         |

## Desarrollo

Explica el tema como si se lo contaras a otra persona.

> [!IMPORTANT]
> Lo que seguro que hay que recordar.

## Preguntas de repaso

¿Una pregunta que responda este tema? :: Su respuesta

## Resumen

Tres frases, sin mirar lo anterior.

## Fuentes

- Libro, página o enlace.
`,
  // Los datos de arriba son los de la portada al exportar a PDF.
  assignment: () => `---
titulo: "Título del trabajo"
subtitulo: ""
autor: "Tu nombre"
asignatura: "Asignatura"
curso: "Curso y grupo"
centro: ""
fecha: ${today()}
---

# Título del trabajo

## Introducción

Qué tema tratas, por qué importa y qué va a encontrar quien lo lea.

## Desarrollo

### Primera idea

Explícala y apóyala en un dato, un ejemplo o una cita[^1].

> Una cita textual va así, con su autoría al final.

### Segunda idea

Relaciónala con la anterior.

| Aspecto | Primera opción | Segunda opción |
| :------ | :------------- | :------------- |
|         |                |                |

## Conclusiones

Responde a lo que planteaste en la introducción, sin ideas nuevas.

## Bibliografía

- Apellido, N. (año). *Título del libro*. Editorial.
- Apellido, N. (año). *Título de la página*. https://ejemplo.org

[^1]: De dónde sale el dato.
`,
  lab: () => `---
titulo: "Título de la práctica"
autor: "Tu nombre"
asignatura: "Asignatura"
curso: "Curso y grupo"
fecha: ${today()}
---

# Título de la práctica

## Objetivo

Qué quieres comprobar o construir, en una o dos frases.

## Material

- [ ] Lo que hace falta tener preparado

## Procedimiento

1. El primer paso, con el detalle suficiente para que otra persona lo repita.
2. El segundo paso.

\`\`\`python
print("El código de la práctica, si lo hay")
\`\`\`

## Resultados

| Prueba | Valor esperado | Valor obtenido |
| :----- | -------------: | -------------: |
| 1      |                |                |

## Análisis

Explica los resultados y de dónde pueden venir las diferencias. Las fórmulas van así:

$$
error = \\frac{|obtenido - esperado|}{esperado} \\cdot 100
$$

## Conclusiones

Si se ha cumplido el objetivo y qué cambiarías la próxima vez.
`,
  slides: () => `---
autor: "Tu nombre"
asignatura: "Asignatura"
fecha: ${today()}
---

# Título de la presentación

Una frase que diga de qué trata.

---

## De qué voy a hablar

1. El problema
2. La idea
3. El resultado

---

## Una idea por diapositiva

- Frases cortas
- Pocas líneas
- Lo demás, de palabra

---

## Un ejemplo vale más

| Antes         | Después           |
| :------------ | :---------------- |
| Mucho que leer | Un dato y su porqué |

---

## Para llevarse a casa

> La frase que quieres que recuerden.

---

# Gracias

¿Preguntas?
`,
  report: () => `# Título del informe

- **Autoría:**
- **Fecha:** ${today()}

## Resumen

La conclusión y lo que se recomienda, para quien solo lea esta parte.

## Contexto

Por qué se hace este informe y qué pregunta responde.

## Método

De dónde salen los datos y cómo se han analizado.

## Resultados

| Indicador | Antes | Ahora |
| :-------- | ----: | ----: |
|           |       |       |

## Conclusiones

Qué significan los resultados y qué límites tienen.

## Recomendaciones

1. Qué hacer, quién y cuándo.
`,
  decision: () => `# Decisión: título breve

- **Estado:** propuesta
- **Fecha:** ${today()}
- **Quién decide:**

## Contexto

Qué problema hay y qué condiciones limitan la solución.

## Opciones

### Opción A

- **A favor:**
- **En contra:**

### Opción B

- **A favor:**
- **En contra:**

## Decisión

Qué opción se elige y por qué.

## Consecuencias

- Qué mejora, qué empeora y qué habrá que revisar más adelante.
`,
  bug: () => `# Error: qué falla y dónde

## Descripción

Qué ocurre, en una o dos frases.

## Pasos para reproducirlo

1. Abrir la página
2. Pulsar el botón
3. Ver el error

## Resultado esperado

Lo que debería ocurrir.

## Resultado actual

Lo que ocurre. Añade una captura si ayuda.

## Entorno

- **Versión:**
- **Sistema:**
- **Navegador:**

## Registro

\`\`\`text
Pega aquí el mensaje de error.
\`\`\`
`,
  changelog: () => `# Registro de cambios

Los cambios importantes de cada versión, de la más reciente a la más antigua.

## Sin publicar

### Añadido

- Una función nueva.

### Cambiado

- Algo que ahora funciona de otra forma.

### Corregido

- Un error que ya no ocurre.

## 1.0.0 - ${today()}

### Añadido

- Primera versión.
`,
  resume: () => `# Nombre y apellidos

Profesión o especialidad

Ciudad | correo@example.com | [Sitio web](https://example.com)

## Perfil

Qué haces, con cuánta experiencia y qué buscas, en dos o tres frases.

## Experiencia

### Puesto, Empresa

*Mes de año - actualidad*

- Un logro, con una cifra si es posible.

### Puesto anterior, Empresa

*Mes de año - mes de año*

- Un logro, con una cifra si es posible.

## Formación

### Título, Centro

*Año - año*

## Habilidades

- **Técnicas:**
- **Idiomas:**
`,
};
