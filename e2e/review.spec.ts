import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { closeSafariNotice, preparePage, pressMod } from './browser';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const NOTES = '# Capitales\n\n¿Francia? :: París\n¿Italia? :: Roma, con $x^2$\n';

const editor = (page: Page) => page.getByRole('textbox', { name: 'Editor de Markdown' });
const isWide = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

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
  await editor(page).focus();
  await pressMod(page, 'a');
  await page.waitForTimeout(100);
  await page.keyboard.insertText(NOTES);
  // Safari avisa cuando ya hay algo escrito que se podría perder.
  await closeSafariNotice(page);
  if (!isWide(page)) await page.getByText('Vista previa', { exact: true }).click();
});

test.afterEach(() => {
  expect(problems).toEqual([]);
});

test('repasa las tarjetas del documento y recuerda cuándo vuelven', async ({ page }) => {
  await expect(page.getByText('2 tarjetas de repaso')).toBeVisible();
  await expectNoViolations(page);
  const open = page.getByRole('button', { name: 'Repasar', exact: true });
  await open.click();
  const review = page.getByRole('dialog', { name: 'Repasar las tarjetas' });
  await expect(review.getByText('¿Francia?')).toBeVisible();
  await expect(review.getByText('París')).toHaveCount(0);
  await expectNoViolations(page);

  await review.getByRole('button', { name: 'Ver la respuesta' }).click();
  await expect(review.getByText('París')).toBeInViewport();
  await expectNoViolations(page);
  await review.getByRole('button', { name: 'No la sabía' }).click();
  // Con el teclado, sin tocar los botones.
  await expect(review.getByText('¿Italia?')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(review.locator('.katex')).toBeVisible();
  await page.keyboard.press('2');
  await expect(review.getByText('Queda 1')).toBeVisible();
  await page.keyboard.press('Enter');
  await review.getByRole('button', { name: 'La sabía vuelve mañana', exact: true }).click();
  await expect(review.getByText('Has sabido 1 de 2 a la primera.')).toBeVisible();
  await expectNoViolations(page);
  await review.getByRole('button', { name: 'Cerrar' }).click();
  await expect(open).toBeFocused();

  // Se guarda con el documento: al volver, hoy ya no toca ninguna.
  await page.reload();
  await open.click();
  await expect(review.getByRole('heading', { name: 'Hoy no toca ninguna' })).toBeVisible();
  await review.getByRole('button', { name: 'Repasarlas todas' }).click();
  await expect(review.getByText('Quedan 2')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(review).toHaveCount(0);
});

test('el repaso cabe en una pantalla pequeña', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  const vista = page.getByText('Vista previa', { exact: true });
  if (await vista.isVisible()) await vista.click();
  await page.getByRole('button', { name: 'Repasar', exact: true }).click();
  const review = page.getByRole('dialog', { name: 'Repasar las tarjetas' });
  await review.getByRole('button', { name: 'Ver la respuesta' }).click();
  await expect(review.getByRole('button', { name: 'La sabía vuelve mañana', exact: true })).toBeInViewport();
  const overflow = await review.evaluate((node) => node.scrollWidth - node.clientWidth);
  expect(overflow).toBe(0);
});

test('Para hoy reúne lo que toca y vuelve a la lista al terminar', async ({ page }) => {
  const openToday = async () => {
    if (!isWide(page)) await page.getByRole('button', { name: 'Abrir menú' }).click();
    await page.getByRole('button', { name: 'Para hoy' }).click();
  };
  await openToday();
  const today = page.getByRole('dialog', { name: 'Para hoy' });
  await expect(today.getByText('Hoy no toca ninguna.')).toBeVisible();
  await expectNoViolations(page);
  await today.getByRole('button', { name: /2 nuevas/ }).click();
  const review = page.getByRole('dialog', { name: 'Repasar las tarjetas' });
  await expect(review.getByText('Quedan 2')).toBeVisible();
  // Se falla una y se deja a medias: sigue tocando hoy.
  await page.keyboard.press('Space');
  await page.keyboard.press('1');
  await expect(review.getByText('¿Italia?')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(today.getByText('Toca 1 tarjeta de 1 documento.')).toBeVisible();
  await expect(today.getByRole('button', { name: /1 nueva/ })).toBeVisible();
  await expectNoViolations(page);
  await today.getByRole('button', { name: 'Repasar 1 tarjeta' }).click();
  await expect(review.getByText('¿Francia?')).toBeVisible();
  await expect(review.getByText('Queda 1')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 320, height: 256 });
  await expect(today.getByRole('button', { name: 'Repasar 1 tarjeta' })).toBeVisible();
  const overflow = await today.evaluate((node) => node.scrollWidth - node.clientWidth);
  expect(overflow).toBe(0);
  await page.keyboard.press('Escape');
  await expect(today).toHaveCount(0);
});

test('el examen de prueba se imprime en dos hojas', async ({ page, browserName }) => {
  await page.evaluate(() => {
    window.print = () => {
      document.documentElement.dataset.printed = document.title;
    };
  });
  if (!isWide(page)) await page.getByRole('button', { name: 'Abrir menú' }).click();
  await page.getByRole('button', { name: 'Para hoy' }).click();
  await page.getByRole('dialog', { name: 'Para hoy' }).getByRole('button', { name: 'Examen de prueba' }).click();
  const exam = page.getByRole('dialog', { name: 'Examen de prueba' });
  await expect(exam.getByRole('checkbox', { name: /2 tarjetas/ })).toBeChecked();
  await expectNoViolations(page);
  const size = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 256 });
  const overflow = await exam.evaluate((node) => node.scrollWidth - node.clientWidth);
  expect(overflow).toBe(0);
  if (size) await page.setViewportSize(size);
  await exam.getByLabel('Título').fill('Examen de capitales');
  await exam.getByRole('button', { name: 'Imprimir o guardar en PDF' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-printed', 'Examen de capitales');

  await page.emulateMedia({ media: 'print' });
  const sheets = page.locator('.print-root .exam-sheet');
  await expect(sheets.first().getByText('¿Italia?')).toBeVisible();
  await expect(sheets.first().getByText('Roma')).toHaveCount(0);
  await expect(sheets.last().locator('.katex')).toBeVisible();
  if (browserName === 'chromium') {
    const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
    expect([...pdf.matchAll(/\/MediaBox/g)]).toHaveLength(2);
  }
});
