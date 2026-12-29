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

1. Una pregunta que responda este tema.

## Resumen

Tres frases, sin mirar lo anterior.

## Fuentes

- Libro, página o enlace.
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
