import type { Locale } from '../types';

export type TemplateId = 'guide' | 'blog' | 'readme';

const today = () => new Date().toISOString().slice(0, 10);

const es: Record<TemplateId, () => string> = {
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
};

const en: Record<TemplateId, () => string> = {
  guide: () => `# Syntax guide

## Text

**Bold**, *italic*, ~~strikethrough~~, \`code\` and [a link](https://commonmark.org).
A sentence with a footnote[^1].

[^1]: The text of the note appears at the end.

## Lists

- An item
    - Another one inside
1. First
2. Second

- [x] Finished task
- [ ] Pending task

## Quotes and callouts

> A quote.

> [!TIP]
> NOTE, IMPORTANT, WARNING and CAUTION also exist.

## Table

| Left | Center | Right |
| :--- | :----: | ----: |
| a    |   b    |     c |

## Code

\`\`\`js
const greeting = 'Hello';
\`\`\`

## Formulas and diagrams

The formula $E = mc^2$ is inline and this one has its own block:

$$
\\int_0^1 x^2 \\, dx = \\frac{1}{3}
$$

\`\`\`mermaid
flowchart LR
  A[Write] --> B[Review]
\`\`\`
`,
  blog: () => `---
title: "Post title"
description: "One-sentence summary."
pubDate: ${today()}
tags: []
draft: true
---

Introduce the topic and what the reader will learn.

## First section

Develop the main idea.

## Conclusion

Sum up what matters.
`,
  readme: () => `# Project name

What it does and who it is for, in one sentence.

## Installation

\`\`\`sh
npm install
\`\`\`

## Usage

\`\`\`sh
npm start
\`\`\`

## Contributing

Open an issue before proposing a large change.

## License

MIT
`,
};

const templates: Record<Locale, Record<TemplateId, () => string>> = { es, en };

export const templateText = (id: TemplateId, locale: Locale): string => templates[locale][id]();
