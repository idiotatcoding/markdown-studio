import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { preparePage, pressMod } from './browser';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

const editor = (page: Page) => page.getByRole('textbox', { name: 'Editor de Markdown' });
const isWide = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations).toEqual([]);
}

async function openFromSidebar(page: Page, name: string) {
  if (!isWide(page)) await page.getByRole('button', { name: 'Abrir menú' }).click();
  await page.getByRole('button', { name, exact: true }).last().click();
}

/**
 * Vacía el editor con el teclado. `fill` selecciona de forma nativa y, en Android, CodeMirror lo toma
 * por un arrastre de los tiradores: durante un segundo no escribe la selección en el DOM.
 */
async function clear(page: Page) {
  await editor(page).focus();
  await pressMod(page, 'a');
  await page.keyboard.press('Delete');
  await expect(editor(page)).toHaveText('Escribe en Markdown');
}

let problems: string[] = [];

test.beforeEach(async ({ page }) => {
  problems = await preparePage(page);
  await page.goto('/');
  // El documento de bienvenida tiene sus propias pruebas en vault.spec.ts.
  await clear(page);
  await editor(page).blur();
});

test.afterEach(() => {
  // Incluye las infracciones de la CSP.
  expect(problems).toEqual([]);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`sin fallos de accesibilidad ni de contraste (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
    await expectNoViolations(page);
    await editor(page).fill('# Título\n\n**negrita** [enlace](https://example.com) `código`\n\n> cita');
    await expectNoViolations(page);
    await page.getByRole('radio', { name: 'Vista previa' }).check({ force: true });
    await expectNoViolations(page);
    for (const name of ['Ajustes', 'Accesibilidad', 'Acerca de']) {
      await openFromSidebar(page, 'Ajustes y sincronización');
      const settings = page.getByRole('dialog', { name: 'Ajustes' });
      if (name !== 'Ajustes') await settings.getByRole('button', { name }).click();
      await expect(page.getByRole('dialog', { name })).toBeVisible();
      await expectNoViolations(page);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
  });

  test(`contraste 7:1 en la barra lateral (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    if (!isWide(page)) await page.getByRole('button', { name: 'Abrir menú' }).click();
    const { violations, passes } = await new AxeBuilder({ page })
      .include('.sidebar-content')
      .withRules(['color-contrast-enhanced'])
      .analyze();
    expect(violations).toEqual([]);
    expect(passes).toHaveLength(1);
  });
}

test('skip-link es el primer foco y lleva al contenido', async ({ page }) => {
  await page.reload(); // El foco empieza al principio de la página.
  await expect(editor(page)).toBeVisible();
  await page.keyboard.press('Tab');
  const link = page.getByRole('link', { name: 'Saltar al contenido' });
  await expect(link).toBeFocused();
  await expect(link).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Encabezados' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(editor(page)).toBeFocused();
});

test('el teclado entra y sale del editor y el foco es visible', async ({ page }) => {
  await editor(page).focus();
  await page.keyboard.type('hola');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Shift+Tab');
  await expect(editor(page)).not.toBeFocused();
  const focused = page.locator('*:focus');
  await expect(focused).toHaveCount(1);
  await page.keyboard.press('Tab');
  await expect(editor(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(editor(page)).toBeFocused();
  await expect(editor(page)).toHaveText(/^hola {4}$/);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Tab');
  await expect(editor(page)).not.toBeFocused();
});

test('la barra lateral muestra todos sus accesos sin desplazarse', async ({ page }) => {
  if (!isWide(page)) await page.getByRole('button', { name: 'Abrir menú' }).click();
  const backup = page.getByRole('button', { name: 'Backup de bóveda' });
  await expect(backup).toBeInViewport({ ratio: 1 });
});

test('la lista de documentos es lo que más sitio ocupa en la barra lateral', async ({ page }) => {
  // Un portátil pequeño, donde menos cabe.
  if (isWide(page)) await page.setViewportSize({ width: 1280, height: 720 });
  else await page.getByRole('button', { name: 'Abrir menú' }).click();
  const share = await page.evaluate(() => {
    const height = (selector: string) => document.querySelector(selector)?.clientHeight ?? 0;
    return height('.doc-list') / height('.sidebar, .dialog-panel');
  });
  expect(share).toBeGreaterThan(0.35);
});

test('la cabecera muestra el documento abierto y permite cambiarle el nombre', async ({ page }) => {
  const title = page.getByRole('banner').getByRole('heading', { level: 1 });
  await expect(title).toHaveText('Bienvenida');
  await expect(title).toBeInViewport({ ratio: 1 });
  await title.getByRole('button').click();
  await page.getByRole('dialog').getByLabel('Nombre').fill('Diario');
  await page.keyboard.press('Enter');
  await expect(title).toHaveText('Diario');
  await expect(title.getByRole('button')).toBeFocused();
});

test('el corrector no revisa el código ni las direcciones', async ({ page }) => {
  await editor(page).fill('Holaa `codigoo` https://example.com/xyz\n\n```\nbloquee\n```\n\n<i>fin</i>\n\n| Tablaa |\n| --- |\n| textoo |');
  await expect(editor(page)).toHaveAttribute('autocorrect', 'on');
  await expect(editor(page).locator('[spellcheck=false]')).toHaveText([
    '`codigoo`',
    'https://example.com/xyz',
    '```',
    'bloquee',
    '```',
    '<i>',
    '</i>',
  ]);
});

test('la barra de formato agrupa los títulos y deja lo más usado a la vista', async ({ page }) => {
  const toolbar = page.getByRole('toolbar', { name: 'Formato' });
  const headings = toolbar.getByRole('button', { name: 'Encabezados' });
  for (const name of ['Negrita', 'Cursiva', 'Lista', 'Lista de tareas', 'Enlace']) {
    await expect(toolbar.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
  }
  await editor(page).focus();
  await page.keyboard.type('Compra');
  await headings.click();
  await expectNoViolations(page);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(editor(page)).toHaveText('## Compra');
  await expect(editor(page)).toBeFocused();

  // Con el menú abierto, las flechas laterales no mueven el foco de la barra.
  await headings.click();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('menuitem', { name: 'Encabezado 1' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(headings).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(toolbar.getByRole('button', { name: 'Negrita' })).toBeFocused();
});

test('el selector de vista funciona con flechas y muestra el foco', async ({ page }) => {
  const start = page.getByRole('radio', { checked: true });
  await start.focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  const label = page.locator('.segmented label:has(:focus)');
  await expect(label).toHaveCSS('outline-width', '2px');
});

test('las ventanas devuelven el foco al cerrarse', async ({ page }) => {
  test.skip(!isWide(page), 'El botón de la cabecera solo existe en escritorio');
  const button = page.getByRole('banner').getByRole('button', { name: 'Ajustes' });
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
});

test('sin scroll horizontal ni objetivos táctiles pequeños', async ({ page }) => {
  await editor(page).fill('palabra-muy-larga'.repeat(60));
  // La CI y muchos dispositivos usan fuentes más anchas: el espaciado de WCAG 1.4.12 lo simula.
  await page.addStyleTag({ content: '* { letter-spacing: 0.12em; word-spacing: 0.16em }' });
  const widths = isWide(page) ? [1024, 1280, 1920] : [320, page.viewportSize()?.width ?? 0];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `ancho ${width}`).toBe(0);
    for (const control of await page.locator('header :is(button, select, label)').all()) {
      const box = await control.boundingBox();
      if (!box) continue;
      const iconOnly = await control.evaluate((node) => node.textContent === '');
      // Firefox mide en sesentavos de píxel: 44 puede ser 43,9999.
      const least = (iconOnly ? 44 : 36) - 0.01;
      expect(box.height).toBeGreaterThanOrEqual(least);
      expect(box.width).toBeGreaterThanOrEqual(least);
      expect(box.x + box.width, `ancho ${width}`).toBeLessThanOrEqual(width);
    }
  }
});

test('respeta el movimiento reducido', async ({ page }) => {
  const button = page.getByRole('banner').locator('.icon-button').first();
  await expect(button).toHaveCSS('transition-duration', '0.12s');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(button).toHaveCSS('transition-duration', '0s');
});

test('recuerda tema, idioma y vista al recargar', async ({ page }) => {
  await openFromSidebar(page, 'Ajustes y sincronización');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Tema de la aplicación').selectOption('dark');
  await dialog.getByLabel('Idioma').selectOption('en');
  await page.keyboard.press('Escape');
  await page.getByRole('radio', { name: 'Preview' }).check({ force: true });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('radio', { name: 'Preview' })).toBeChecked();
});

test('el autocompletado de HTML se descarga solo al escribir HTML', async ({ page }) => {
  await page.waitForLoadState('networkidle');
  const scripts: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scripts.push(request.url());
  });
  await editor(page).click();
  await page.keyboard.type('# Hola\n\n');
  expect(scripts).toEqual([]);
  await page.keyboard.type('<b>a</b>\n\n');
  await expect.poll(() => scripts.length).toBeGreaterThan(0);
  await expect(async () => {
    await page.keyboard.type('<');
    await page.keyboard.type('ta');
    await expect(page.getByRole('option', { name: 'table' })).toBeVisible({ timeout: 1000 });
  }).toPass();
});

test('al abrir una ventana, el foco va a ella y no al botón de cerrar', async ({ page }) => {
  await pressMod(page, 'k');
  const commands = page.getByRole('combobox', { name: 'Buscar un comando' });
  await expect(commands).toBeFocused();
  // Con una opción ya elegida, un lector de pantalla la diría en lugar del campo.
  await expect(commands).not.toHaveAttribute('aria-activedescendant');
  await page.keyboard.type('acerca');
  await expect(commands).toHaveAttribute('aria-activedescendant');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Acerca de' })).toBeFocused();
});

test('con la página al 400 % queda sitio para escribir', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 256 });
  await expect(page.locator('.status-bar')).toBeHidden();
  const { height } = (await page.locator('.cm-scroller').boundingBox()) ?? { height: 0 };
  expect(height).toBeGreaterThan(120);
});

test('con alto contraste se distingue lo que está elegido', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Playwright solo lo simula en Chromium');
  await page.emulateMedia({ forcedColors: 'active' });
  const background = (name: string) =>
    page
      .locator('.segmented label', { hasText: name })
      .evaluate((label) => getComputedStyle(label).backgroundColor);
  const selected = isWide(page) ? 'Dividido' : 'Editor';
  expect(await background(selected)).not.toBe(await background('Vista previa'));
  // Sin esto el texto sale sobre una banda de su mismo color.
  await expect(page.locator('.segmented label', { hasText: selected })).toHaveCSS(
    'forced-color-adjust',
    'none',
  );
});
