import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { closeSafariNotice, preparePage, pressMod } from './browser';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const PROPERTIES = `---
titulo: "Los volcanes"
autor: "Ada Lovelace"
asignatura: "Ciencias"
fecha: 2026-12-30
---
`;

const editor = (page: Page) => page.getByRole('textbox', { name: 'Editor de Markdown' });
const isWide = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

async function write(page: Page, text: string) {
  await editor(page).focus();
  await pressMod(page, 'a');
  await page.waitForTimeout(100);
  await page.keyboard.insertText(text);
  await page.waitForTimeout(100);
}

async function command(page: Page, name: string) {
  await pressMod(page, 'k');
  await expect(page.getByRole('combobox', { name: 'Buscar un comando' })).toBeFocused();
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
}

async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations).toEqual([]);
}

let problems: string[] = [];

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  problems = await preparePage(page);
  await page.goto('/');
  await expect(editor(page)).toContainText('Te damos la bienvenida');
});

test.afterEach(() => {
  expect(problems).toEqual([]);
});

test('presenta el documento a pantalla completa, una diapositiva por apartado', async ({ page }) => {
  await write(
    page,
    `${PROPERTIES}\n# Los volcanes\n\n[Ir a tipos](#tipos)\n\n## Tipos\n\n- Escudo\n\n## Partes\n\n${'Mucho texto en la misma diapositiva. '.repeat(60)}`,
  );
  if (isWide(page)) await page.getByRole('button', { name: 'Presentar' }).click();
  else {
    await page.getByRole('button', { name: 'Abrir menú' }).click();
    await page.getByRole('button', { name: 'Presentar' }).click();
  }
  const show = page.getByRole('dialog', { name: 'Presentar' });
  await expect(show.getByRole('heading', { name: 'Los volcanes' })).toBeVisible();
  await expect(show.getByText('Ada Lovelace · Ciencias · 30 de diciembre de 2026')).toBeVisible();
  await expect(show.getByText('Diapositiva 1 de 3')).toBeAttached();
  await expectNoViolations(page);

  await page.keyboard.press('ArrowRight');
  await expect(show.getByRole('heading', { name: 'Tipos' })).toBeVisible();
  await page.keyboard.press('End');
  await expect(show.getByRole('heading', { name: 'Partes' })).toBeVisible();
  // Lo que no cabe se encoge en vez de salirse.
  const frame = page.locator('.present-frame');
  await expect
    .poll(() => frame.evaluate((box) => [box.scrollWidth - box.clientWidth, box.scrollHeight - box.clientHeight]))
    .toEqual([0, 0]);
  await page.keyboard.press('ArrowRight');
  await expect(show.getByText('Diapositiva 3 de 3')).toBeAttached();
  await page.keyboard.press('Home');
  await show.getByRole('link', { name: 'Ir a tipos' }).click();
  await expect(show.getByText('Diapositiva 2 de 3')).toBeAttached();
  // Con el ratón o el dedo: a la izquierda se vuelve y en el resto se avanza.
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  await page.mouse.click(width * 0.1, height * 0.6);
  await expect(show.getByText('Diapositiva 1 de 3')).toBeAttached();
  await page.mouse.click(width * 0.6, height * 0.6);
  await expect(show.getByText('Diapositiva 2 de 3')).toBeAttached();
  await show.getByRole('button', { name: 'Salir de la presentación' }).click();
  await expect(show).toHaveCount(0);
  await expect(page.getByRole('button', { name: isWide(page) ? 'Presentar' : 'Abrir menú' })).toBeVisible();
});

test('la chuleta está a mano y escribe en el documento', async ({ page }) => {
  await write(page, 'Hola ');
  await closeSafariNotice(page);
  const toggle = page.getByRole('button', { name: 'Chuleta de Markdown' });
  await toggle.click();
  const sheet = isWide(page)
    ? page.getByRole('complementary', { name: 'Chuleta de Markdown' })
    : page.getByRole('dialog', { name: 'Chuleta de Markdown' });
  await expect(sheet.getByRole('button', { name: 'Diagrama' })).toBeAttached();
  await expectNoViolations(page);
  await sheet.getByRole('button', { name: 'Negrita' }).click();
  await expect(editor(page)).toHaveText('Hola **texto**');
  await expect(editor(page)).toBeFocused();
  // Con sitio, se queda abierta mientras se escribe.
  await expect(sheet).toHaveCount(isWide(page) ? 1 : 0);
  await page.keyboard.insertText('mundo');
  await expect(editor(page)).toHaveText('Hola **mundo**');
});

test('un trabajo sale en PDF con portada, índice y números de página', async ({ page, browserName }) => {
  await page.evaluate(() => {
    window.print = () => {
      document.documentElement.dataset.printed = document.title;
    };
  });
  const text = `\n# Los volcanes\n\n## Tipos\n\n${'Un párrafo de relleno.\n\n'.repeat(90)}\n### En escudo\n\n${'Otro párrafo.\n\n'.repeat(60)}\n## Final\n`;
  await write(page, PROPERTIES + text);
  await command(page, 'exportar y');
  const dialog = page.getByRole('dialog', { name: 'Exportar y compartir' });
  await dialog.getByRole('radio', { name: 'PDF' }).check();
  // Tiene autoría: es para entregar.
  await expect(dialog.getByRole('checkbox', { name: 'Portada' })).toBeChecked();
  await expect(dialog.getByLabel('Autoría')).toHaveValue('Ada Lovelace');
  await dialog.getByLabel('Centro').fill('IES Ejemplo');
  await expectNoViolations(page);
  await dialog.getByRole('button', { name: 'Exportar', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-printed', 'Bienvenida');

  await page.emulateMedia({ media: 'print' });
  const printed = page.locator('.print-root');
  const cover = printed.locator('.md-cover');
  await expect(cover.getByRole('heading', { name: 'Los volcanes' })).toBeVisible();
  await expect(cover).toContainText('IES Ejemplo');
  await expect(cover).toContainText('30 de diciembre de 2026');
  // El título ya está en la portada.
  await expect(printed.getByRole('heading', { level: 1 })).toHaveCount(1);
  const toc = printed.getByRole('navigation');
  await expect(toc.getByRole('link')).toHaveText([/^Tipos/, /^En escudo/, /^Final/]);
  if (browserName === 'chromium') {
    const pages = (await toc.locator('.md-toc-page').allTextContents()).map(Number);
    const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
    // El último apartado está en la última página, y el primero, detrás de la portada y el índice.
    expect(pages[0]).toBe(3);
    expect(pages.at(-1)).toBe([...pdf.matchAll(/\/MediaBox/g)].length);
    expect(pages[1]).toBeGreaterThan(3);
    expect(pages[1]).toBeLessThan(pages.at(-1) ?? 0);
  }
});

test('las plantillas de clase se crean y la de presentación ya está repartida', async ({ page }) => {
  await command(page, 'nuevo: práctica');
  await expect(page).toHaveTitle('Práctica - Markdown Studio');
  await expect(editor(page)).toContainText('# Título de la práctica');
  await command(page, 'nuevo: presentación');
  await expect(page).toHaveTitle('Presentación - Markdown Studio');
  await command(page, 'presentar');
  const show = page.getByRole('dialog', { name: 'Presentar' });
  await expect(show.getByText('Diapositiva 1 de 6')).toBeAttached();
  await show.getByRole('button', { name: 'Salir de la presentación' }).click();
  await expect(editor(page)).toBeVisible();
});

test('un documento se reparte con un enlace y cada persona guarda su copia', async ({ page, browser }) => {
  await write(page, '# Ejercicio 1\n\nResuelve la ecuación $x^2 = 4$.');
  await closeSafariNotice(page);
  await command(page, 'compartir con');
  const dialog = page.getByRole('dialog', { name: 'Compartir con un enlace' });
  await expect(dialog.getByRole('img', { name: 'Código QR del enlace' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Copiar enlace' })).toBeFocused();
  await expectNoViolations(page);
  const link = await dialog.getByLabel('Enlace', { exact: true }).inputValue();

  // Otra persona, en otro navegador: allí todavía no hay nada guardado.
  const context = await browser.newContext({ locale: 'es-ES' });
  const student = await context.newPage();
  const found = await preparePage(student);
  await student.goto(link);
  const received = student.getByRole('dialog', { name: 'Documento compartido' });
  await expect(received).toContainText('Te han enviado «Bienvenida», de');
  await expectNoViolations(student);
  await received.getByRole('button', { name: 'Guardar mi copia' }).click();
  await expect(received).toHaveCount(0);
  // La bienvenida se llama igual: no se sustituye.
  await expect(student).toHaveTitle('Bienvenida (2) - Markdown Studio');
  await expect(editor(student)).toContainText('Ejercicio 1');
  // Al recargar no se vuelve a preguntar.
  expect(new URL(student.url()).hash).toBe('');
  expect(found).toEqual([]);

  // Otra vez el mismo enlace, después de escribir: se vuelve a lo suyo.
  await write(student, 'Mi respuesta');
  await student.goto(link);
  await expect(received).toContainText('Ya guardaste una copia: «Bienvenida (2)».');
  await received.getByRole('button', { name: 'Abrir mi copia' }).click();
  await expect(editor(student)).toHaveText('Mi respuesta');

  await student.goto(link.slice(0, -5));
  await expect(received).toContainText('Este enlace está incompleto');
  await context.close();
});
