import type { Welcome } from './welcome';

export const welcomeEn: Welcome = {
  nombre: 'Welcome',
  contenido: (commands) => `# Welcome

This document is for trying things out: write all over it. Everything is saved for you, **on this device**, with no account and no connection.

## 1. Write

- [x] Open the app
- [ ] Tick this box in the preview and watch the text change
- [ ] Make this word bold with the formatting bar
- [ ] Type \`/\` on an empty line and insert a table

Can't remember how to write something? Open the **Markdown cheat sheet** ${commands ? 'with the book button' : 'from the menu'}.

## 2. Organize

- [ ] Create a document with **New**: blank or from a template
- [ ] Type \`[[\` to link another document
${commands ? `- [ ] Open the commands with \`${commands}\`: everything is there\n` : ''}
## 3. Show it

- [ ] Press **Present** and see this document as slides
- [ ] **Export** it to PDF, with its cover and its table of contents

> [!IMPORTANT]
> If you clear your browser data, your documents are deleted too. Make a **vault backup** (a copy of everything in one file) now and then: the app will remind you.

When you finish, move this document to the trash from its menu.
`,
};
