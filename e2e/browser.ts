import type { Locator, Page } from '@playwright/test';

/** Avisos que el navegador escribe por su cuenta. No son fallos de la aplicación. */
const BROWSER_NOTES = [
  // Playwright, donde se prueba sin él.
  'Service Worker registration blocked by Playwright',
  // Firefox.
  'This site appears to use a scroll-linked positioning effect',
  'The execution of microtasks on this page was reordered',
  // WebKit.
  'was preloaded using link preload but not used',
  // Las medidas que faltan se entregan en el fotograma siguiente.
  'ResizeObserver loop completed with undelivered notifications',
];

/**
 * CodeMirror, tras un salto entre líneas con alturas estimadas: a la sexta vuelta deja de medir y
 * sigue en el fotograma siguiente. Solo pasa a veces en WebKit, y el texto queda bien colocado, que
 * es lo que comprueban las pruebas. En los demás navegadores sería un fallo.
 */
const MEASURE_NOTE = 'Measure loop restarted more than 5 times';

const isWebKit = (page: Page) => page.context().browser()?.browserType().name() === 'webkit';

/** La tecla del sistema: WebKit se presenta como un Mac también en Linux. */
export const modifier = (page: Page): 'Meta' | 'ControlOrMeta' =>
  isWebKit(page) ? 'Meta' : 'ControlOrMeta';

export const pressMod = (page: Page, key: string): Promise<void> =>
  page.keyboard.press(`${modifier(page)}+${key}`);

/** Prepara la página y apunta sus errores y avisos, incluidas las infracciones de la CSP. */
export async function preparePage(page: Page): Promise<string[]> {
  const problems: string[] = [];
  const add = (text: string) => {
    if (isWebKit(page) && text === MEASURE_NOTE) return;
    if (!BROWSER_NOTES.some((note) => text.includes(note))) problems.push(text);
  };
  if (isWebKit(page)) {
    // El navegador cambia `userAgent` y no `platform`: CodeMirror y la aplicación no coincidirían.
    await page.context().addInitScript(() => {
      const platform = navigator.userAgent.includes('iPhone') ? 'iPhone' : 'MacIntel';
      Object.defineProperty(navigator, 'platform', { value: platform });
    });
  }
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) add(message.text());
  });
  page.on('pageerror', (error) => {
    add(error.message);
  });
  return problems;
}

/** En un iPhone, el aviso de Safari tapa parte de la página hasta cerrarlo. */
export async function closeSafariNotice(page: Page): Promise<void> {
  if (isWebKit(page)) await page.getByRole('button', { name: 'Entendido' }).click();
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
