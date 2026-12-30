import type { Welcome } from './welcome';

/** Va en la carga inicial porque es lo primero que se ve. */
export const welcomeEs: Welcome = {
  nombre: 'Bienvenida',
  contenido: (commands) => `# Te damos la bienvenida

Este documento es para probar: escribe encima sin miedo. Todo se guarda solo, **en este dispositivo**, sin cuenta y sin conexión.

## 1. Escribe

- [x] Abrir la aplicación
- [ ] Marcar esta casilla en la vista previa y ver cómo cambia el texto
- [ ] Poner esta palabra en negrita con la barra de formato
- [ ] Escribir \`/\` en una línea vacía e insertar una tabla

¿No recuerdas cómo se escribe algo? Abre la **chuleta de Markdown** ${commands ? 'con el botón del libro' : 'desde el menú'}.

## 2. Organiza

- [ ] Crear un documento con **Nuevo**: en blanco o desde una plantilla
- [ ] Escribir \`[[\` para enlazar otro documento
${commands ? `- [ ] Abrir los comandos con \`${commands}\`: ahí está todo\n` : ''}
## 3. Enséñalo

- [ ] Pulsar **Presentar** y ver este documento como diapositivas
- [ ] **Exportar** a PDF, con su portada y su índice

> [!IMPORTANT]
> Si borras los datos del navegador, también se borran tus documentos. Haz un **backup de bóveda** (una copia de todo en un archivo) de vez en cuando: la aplicación te lo recordará.

Cuando termines, envía este documento a la papelera desde su menú.
`,
};
