import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { closeSafariNotice, preparePage, pressMod } from './browser';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const FILLER = 'Un párrafo para que haya que desplazarse.\n\n'.repeat(40);
const NOTES = `# Célula\n\nLa **mitocondria** da energía y **el núcleo, que está en el centro de la célula y tiene su propia membrana**, guarda el ADN. Einstein: **$E=mc^2$**.\n\n${FILLER}Al final, **la vacuola**.\n`;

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
  await closeSafariNotice(page);
});

test.afterEach(() => {
  expect(problems).toEqual([]);
});

async function openCover(page: Page) {
  if (!isWide(page)) await page.getByRole('button', { name: 'Abrir menú' }).click();
  await page.getByRole('button', { name: 'Repasar tapando' }).click();
  const cover = page.getByRole('dialog', { name: 'Repasar tapando' });
  await expect(cover.getByText('Quedan 4')).toBeVisible();
  return cover;
}

test('tapa las negritas del documento y las destapa', async ({ page }) => {
  const cover = await openCover(page);
  const text = (hasText: string) => cover.locator('.cover-text', { hasText });
  const word = text('mitocondria');
  await expect(word).toBeHidden();
  await expect(cover.getByText('da energía')).toBeVisible();
  await expectNoViolations(page);

  await cover.getByRole('button', { name: 'Tapada, 1 de 4' }).click();
  await expect(word).toBeVisible();
  await cover.getByRole('button', { name: 'Tapada, 2 de 4' }).press('Space');
  await expect(text('el núcleo')).toBeVisible();
  const next = cover.getByRole('button', { name: 'Destapar la siguiente' });
  await next.click();
  await expect(cover.getByRole('button', { name: 'E=mc^2', exact: true })).toBeVisible();
  await expect(cover.locator('.katex-html')).toBeVisible();

  // La última está lejos: primero se llega a ella, tapada.
  const last = cover.getByRole('button', { name: 'Tapada, 4 de 4' });
  await expect(last).not.toBeInViewport();
  await next.click();
  await expect(last).toBeInViewport();
  await next.click();
  await expect(text('la vacuola')).toBeInViewport();
  await expect(cover.getByText('Todo destapado').last()).toBeVisible();
  await expectNoViolations(page);
  await cover.getByRole('button', { name: 'Tapar todas' }).click();
  await expect(word).toBeHidden();
  await expect(cover.getByRole('button', { name: 'Tapada, 1 de 4' })).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(cover).toHaveCount(0);
});

test('repasar tapando cabe en una pantalla pequeña', async ({ page }) => {
  const cover = await openCover(page);
  await page.setViewportSize({ width: 320, height: 256 });
  await expect(cover.getByRole('button', { name: 'Destapar la siguiente' })).toBeInViewport();
  const { overflow, body } = await cover.evaluate((node) => ({
    overflow: node.scrollWidth - node.clientWidth,
    body: node.querySelector('.review-body')?.clientHeight ?? 0,
  }));
  expect(overflow).toBe(0);
  // Queda sitio para leer.
  expect(body).toBeGreaterThan(90);
});
