import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { closeSafariNotice, pasteImage, preparePage, pressMod } from './browser';

const editor = (page: Page) => page.getByRole('textbox', { name: 'Editor de Markdown' });
const isWide = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;
const line = (page: Page, text: string) => page.locator('.cm-line', { hasText: text });
const formatButton = (page: Page) => page.getByRole('button', { name: 'Ver el formato al escribir' });

let problems: string[] = [];

test.beforeEach(async ({ page }) => {
  problems = await preparePage(page);
  await page.goto('/');
  await expect(editor(page)).toBeVisible();
});

test.afterEach(() => {
  expect(problems).toEqual([]);
});

/** Sustituye el texto con el teclado, como una persona. */
async function write(page: Page, text: string) {
  await editor(page).focus();
  await pressMod(page, 'a');
  await page.keyboard.press('Delete');
  await expect(editor(page)).toHaveText('Escribe en Markdown');
  await page.keyboard.insertText(text);
}

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
}

test('se escribe viendo el formato, y las marcas salen donde está el cursor', async ({ page }) => {
  await write(
    page,
    '# Compra\n\nComprar **pan** y [leche](https://example.com)\n\n- [ ] ir a la tienda\n\n> [!NOTE]\n> cierra a las 8\n\nfin',
  );
  await formatButton(page).click();
  await expect(formatButton(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(line(page, 'Comprar')).toHaveText('Comprar pan y leche');
  await expect(line(page, 'Compra').first()).toHaveText('Compra');
  await expect(line(page, 'Nota')).toBeVisible();
  for (const colorScheme of ['light', 'dark'] as const) {
    // Sin transiciones: a medias, los colores no son los de ningún tema.
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
    await expectAccessible(page);
  }

  await line(page, 'Compra').first().click();
  await expect(line(page, 'Compra').first()).toHaveText('# Compra');
  await page.keyboard.press('End');
  await page.keyboard.type(' semanal');
  await line(page, 'fin').click();
  await expect(line(page, 'Compra').first()).toHaveText('Compra semanal');

  // Marcar una tarea no mueve el cursor ni enseña sus marcas.
  await editor(page).getByRole('checkbox', { name: 'ir a la tienda' }).click();
  await expect(editor(page).getByRole('checkbox', { name: 'ir a la tienda' })).toBeChecked();

  // Al recargar, sigue activado y no se ve antes el texto sin formato.
  await pressMod(page, 's');
  await expect(page.getByText('Guardado.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(line(page, 'Comprar')).toHaveText('Comprar pan y leche');
  await formatButton(page).click();
  await expect(line(page, 'Comprar')).toHaveText('Comprar **pan** y [leche](https://example.com)');
  await expect(line(page, 'ir a la tienda')).toHaveText('- [x] ir a la tienda');
});

test('con el formato a la vista se dibujan imágenes, fórmulas y diagramas', async ({ page }) => {
  await formatButton(page).click();
  await write(page, 'foto ');
  await pasteImage(editor(page));
  const image = editor(page).getByRole('img', { name: 'foto' });
  await expect(image).toHaveAttribute('src', /^blob:/);
  await expect(image).toHaveJSProperty('naturalWidth', 8);
  await closeSafariNotice(page);
  await page.keyboard.press('End');
  await page.keyboard.insertText('\n\n$$\nx^2\n$$\n\n```mermaid\nflowchart LR\n  A --> B\n```\n\nfin');
  await expect(page.locator('.cm-content .katex')).toBeVisible();
  await expect(page.locator('.cm-content .md-diagram svg')).toBeVisible();
  // Al pulsarlo se edita su texto.
  await page.locator('.cm-content .md-diagram').click();
  await expect(line(page, 'flowchart LR')).toBeVisible();
});

test('una tabla se edita con Tab, Entrar y sus botones', async ({ page }) => {
  await write(page, '| Nombre | Precio |\n| - | -: |\n| pan | 2 |');
  const tools = page.getByRole('group', { name: 'Tabla' });
  await expect(tools).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press('Tab');
  await page.keyboard.type('leche');
  await page.keyboard.press('Tab');
  await page.keyboard.type('1');
  await expect(line(page, 'leche')).toHaveText('| leche  | 1       |');
  // Los avisos quedan por encima de los botones.
  const top = (await tools.boundingBox())?.y ?? 0;
  const notices = await page.locator('.notices').evaluate((element) => element.getBoundingClientRect().bottom);
  expect(notices).toBeLessThanOrEqual(top);
  await tools.getByRole('button', { name: 'Columna después' }).click();
  await expect(editor(page)).toBeFocused();
  await page.keyboard.type('L');
  await expect(line(page, 'leche')).toContainText('| L ');

  await formatButton(page).click();
  await page.keyboard.press('Enter');
  // En Android, CodeMirror junta dos Entrar seguidos.
  await expect(page.locator('.cm-line', { hasText: '|' })).toHaveCount(5);
  // Y no atiende el que llega menos de 50 ms después de un cambio: nadie escribe tan deprisa.
  await page.waitForTimeout(100);
  await page.keyboard.press('Enter');
  // Tampoco conserva el orden de lo que se escribe en el mismo fotograma.
  await expect(tools).toHaveCount(0);
  await page.keyboard.type('fuera');
  await expect(line(page, 'fuera')).toHaveText('fuera');
  await expect(page.locator('.cm-content table tr')).toHaveCount(3);
  await page.locator('.cm-content td', { hasText: 'pan' }).click();
  await expect(tools).toBeVisible();
});

test('la división se arrastra, se mueve con el teclado y se recuerda', async ({ page }) => {
  test.skip(!isWide(page), 'La vista dividida necesita una pantalla ancha.');
  const handle = page.getByRole('separator', { name: 'Ancho del editor' });
  const pane = page.getByRole('region', { name: 'Editor' });
  const width = async () => (await pane.boundingBox())?.width ?? 0;
  const before = await width();
  const box = await handle.boundingBox();
  if (!box) throw new Error('No hay separador');
  const x = box.x + box.width / 2;
  await page.mouse.move(x, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(x + 60, box.y + 200);
  await page.mouse.move(x + 120, box.y + 200);
  await page.mouse.up();
  await expect.poll(async () => Math.round((await width()) - before)).toBeGreaterThan(110);
  await expectAccessible(page);
  const dragged = await width();
  await page.reload();
  await expect.poll(async () => Math.abs((await width()) - dragged)).toBeLessThan(2);
  await handle.focus();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(width).toBeLessThan(dragged - 20);
  await handle.dblclick();
  await expect.poll(async () => Math.abs((await width()) - before)).toBeLessThan(2);
});

test('el tamaño del texto cambia en el editor y en la vista previa, no en el tema', async ({ page }) => {
  const fontSize = (selector: string) =>
    page.locator(selector).first().evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
  const before = await fontSize('.cm-content');
  if (!isWide(page)) await page.getByRole('button', { name: 'Abrir menú' }).click();
  await page.getByRole('button', { name: 'Ajustes y sincronización' }).click();
  await page.getByLabel('Tamaño del texto del documento').selectOption('150');
  await page.keyboard.press('Escape');
  await expect.poll(() => fontSize('.cm-content')).toBeCloseTo(before * 1.5, 1);
  await page.getByRole('radio', { name: 'Vista previa' }).check({ force: true });
  await expect.poll(() => fontSize('.md-content')).toBeGreaterThan(25);
});

test('en un móvil, la barra de formato queda debajo del texto y encima del teclado', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Solo con pantalla táctil.');
  const toolbar = page.getByRole('toolbar', { name: 'Formato' });
  const text = await editor(page).boundingBox();
  const bar = await toolbar.boundingBox();
  expect(bar?.y ?? 0).toBeGreaterThan((text?.y ?? 0) + 200);

  // Un teclado de 300 px que tapa la página, como en Safari.
  const visible = await page.evaluate(() => {
    const height = innerHeight - 300;
    Object.defineProperty(visualViewport, 'height', { value: height });
    visualViewport?.dispatchEvent(new Event('resize'));
    return height;
  });
  await expect
    .poll(async () => {
      const box = await toolbar.boundingBox();
      return Math.round((box?.y ?? 0) + (box?.height ?? 0));
    })
    .toBe(visible);
  await expect(page.locator('.status-bar')).toBeHidden();
});

for (const variant of ['igual', 'sin axe', 'sin escribir', 'con espera', 'sin formato', 'por partes', 'tap'] as const) {
  test(`diagnóstico: ${variant}`, async ({ page }) => {
    const limit = async (name: string, action: () => Promise<unknown>) => {
      const start = Date.now();
      let timer: NodeJS.Timeout | undefined;
      const slow = new Promise((resolve) => {
        timer = setTimeout(() => {
          resolve('COLGADO');
        }, 6000);
      });
      const result = await Promise.race([
        action().then((value) => value ?? 'ok', (error: unknown) => String(error).slice(0, 300)),
        slow,
      ]);
      clearTimeout(timer);
      console.log('PASO', variant, '|', name, Date.now() - start, JSON.stringify(result));
    };
    await write(
      page,
      '# Compra\n\nComprar **pan** y [leche](https://example.com)\n\n- [ ] ir a la tienda\n\n> [!NOTE]\n> cierra a las 8\n\nfin',
    );
    if (variant !== 'sin formato') await formatButton(page).click();
    if (variant === 'igual') await expectAccessible(page);
    await line(page, 'Compra').first().click();
    await page.keyboard.press('End');
    if (variant !== 'sin escribir') await page.keyboard.type(' semanal');
    if (variant === 'con espera') await page.waitForTimeout(800);
    const state = () =>
      page.evaluate(() => {
        const last = [...document.querySelectorAll('.cm-line')].find((l) => l.textContent === 'fin');
        const box = last?.getBoundingClientRect();
        const at = box && document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return [
          box?.top,
          innerHeight,
          visualViewport?.height,
          scrollY,
          at?.className,
          document.activeElement?.className,
          document.querySelector('.notices')?.textContent,
          getSelection()?.toString(),
        ];
      });
    await limit('estado', state);
    if (variant === 'por partes') {
      const box = await line(page, 'fin').boundingBox();
      const [x, y] = [(box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2];
      await limit('mover', () => page.mouse.move(x, y));
      await limit('estado', state);
      await limit('pulsar', () => page.mouse.down());
      await limit('estado', state);
      await limit('soltar', () => page.mouse.up());
    } else if (variant === 'tap') await limit('tap', () => line(page, 'fin').tap({ timeout: 5000 }));
    else await limit('clic', () => line(page, 'fin').click({ timeout: 5000 }));
    await limit('estado', state);
    await limit('tecla', () => page.keyboard.press('ArrowUp'));
    await limit('estado', state);
  });
}
