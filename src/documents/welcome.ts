import type { Locale } from '../types';

/** Va en la carga inicial porque es lo primero que se ve. */
export const WELCOME: Record<Locale, { nombre: string; contenido: string }> = {
  es: {
    nombre: 'Bienvenida',
    contenido: `# Te damos la bienvenida

Markdown Studio guarda lo que escribes **en este dispositivo**, sin cuenta y sin conexión.

## Pruébalo aquí mismo

- [x] Abrir la aplicación
- [ ] Marcar esta casilla en la vista previa y ver cómo cambia el texto
- [ ] Escribir \`/\` en una línea vacía e insertar una tabla
- [ ] Crear un documento con el botón **Nuevo**
- [ ] Abrir los comandos con \`Ctrl+K\` y buscar en todo con \`Ctrl+Shift+F\`
- [ ] Escribir \`[[\` para enlazar otro documento

> [!IMPORTANT]
> Si borras los datos del navegador, también se borran tus documentos. Haz un **backup de bóveda** de vez en cuando: la aplicación te lo recordará.

Cuando termines, puedes enviar este documento a la papelera desde su menú.
`,
  },
  en: {
    nombre: 'Welcome',
    contenido: `# Welcome

Markdown Studio saves what you write **on this device**, with no account and no connection.

## Try it right here

- [x] Open the app
- [ ] Tick this box in the preview and watch the text change
- [ ] Type \`/\` on an empty line and insert a table
- [ ] Create a document with the **New** button
- [ ] Open the commands with \`Ctrl+K\` and search everything with \`Ctrl+Shift+F\`
- [ ] Type \`[[\` to link another document

> [!IMPORTANT]
> If you clear your browser data, your documents are deleted too. Make a **vault backup** now and then: the app will remind you.

When you finish, you can move this document to the trash from its menu.
`,
  },
};
