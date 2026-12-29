import type { Locator, Page } from '@playwright/test';

/** Avisos de rendimiento que Firefox escribe por su cuenta. No son fallos de la aplicación. */
const FIREFOX_NOTES = [
  'This site appears to use a scroll-linked positioning effect',
  'The execution of microtasks on this page was reordered',
];

/** Apunta los errores y avisos de la página, incluidas las infracciones de la CSP. */
export function collectProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    const text = message.text();
    if (!['error', 'warning'].includes(message.type())) return;
    if (!FIREFOX_NOTES.some((note) => text.includes(note))) problems.push(text);
  });
  page.on('pageerror', (error) => problems.push(error.message));
  return problems;
}

/** Pega una imagen de 8 x 8 llamada `foto.png`, sin pasar por el portapapeles. */
export async function pasteImage(editor: Locator): Promise<void> {
  await editor.evaluate(async (element) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 8;
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve);
    });
    const clipboardData = new DataTransfer();
    clipboardData.items.add(new File([blob ?? ''], 'foto.png', { type: 'image/png' }));
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
    // Firefox vacía los datos que recibe el constructor.
    Object.defineProperty(event, 'clipboardData', { value: clipboardData });
    element.dispatchEvent(event);
  });
}
