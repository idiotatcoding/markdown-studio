import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { closeSafariNotice, modifier, preparePage, pressMod } from './browser';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const TEXT = `---
title: Viaje
tags: [mar, 2026]
---

# Viaje

Ver [[Bienvenida]] y [[Presupuesto|el presupuesto]].

\`\`\`
# no es un encabezado
\`\`\`
${'\nUn párrafo.\n'.repeat(60)}
## Regreso

Fin.`;

const editor = (page: Page) => page.getByRole('textbox', { name: 'Editor de Markdown' });
const isWide = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations).toEqual([]);
}

/** En el modo Android, CodeMirror tarda un momento en leer la selección. */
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

async function createBlank(page: Page, name: string) {
  await command(page, 'nuevo blanco');
  await expect(editor(page)).toHaveText('Escribe en Markdown');
  await command(page, 'renombrar');
  await page.getByLabel('Nombre').fill(name);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveTitle(`${name} - Markdown Studio`);
}

let problems: string[] = [];

test.beforeEach(async ({ page }) => {
  problems = await preparePage(page);
  await page.goto('/');
  await expect(editor(page)).toBeVisible();
});

test.afterEach(() => {
  expect(problems).toEqual([]);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`paleta, índice, panel y propiedades sin fallos de accesibilidad (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await write(page, TEXT);
    await closeSafariNotice(page);
    await editor(page).focus();
    for (const [key, name] of [
      ['k', 'Comandos'],
      ['p', 'Abrir documento'],
      ['o', 'Índice del documento'],
    ] as const) {
      await pressMod(page, key);
      const dialog = page.getByRole('dialog', { name });
      await expect(dialog.getByRole('option').first()).toBeVisible();
      await expectNoViolations(page);
      await page.keyboard.press('Escape');
      await expect(editor(page)).toBeFocused();
    }
    await page.getByText('Propiedades', { exact: true }).click();
    await expect(page.getByRole('textbox', { name: 'title' })).toHaveValue('Viaje');
    if (isWide(page)) {
      await page.getByRole('button', { name: 'Índice y enlaces' }).click();
      await expect(page.getByRole('button', { name: 'Regreso', exact: true })).toBeVisible();
    }
    await expectNoViolations(page);
    await page.getByRole('button', { name: 'Editar en crudo' }).click();
    await page.getByRole('textbox', { name: 'Propiedades en YAML' }).fill('a: [');
    await expect(page.getByText(/El YAML no es válido/)).toBeVisible();
    await expectNoViolations(page);
  });
}

test('la lista de comandos sigue a las flechas y cabe en la pantalla', async ({ page }) => {
  await pressMod(page, 'k');
  await expect(page.getByRole('combobox', { name: 'Buscar un comando' })).toBeFocused();
  await page.keyboard.press('ArrowUp'); // La última.
  const last = page.getByRole('dialog').getByRole('option', { selected: true });
  await expect(last).toHaveText('Nuevo: Artículo para Astro');
  await expect(last).toBeInViewport({ ratio: 0.9 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test('el índice lleva al encabezado en el editor y en la vista previa', async ({ page }) => {
  await write(page, TEXT);
  const go = async () => {
    await pressMod(page, 'o');
    const dialog = page.getByRole('dialog', { name: 'Índice del documento' });
    await expect(dialog.getByRole('option')).toHaveText(['Viaje', 'Regreso']);
    await page.keyboard.type('regr');
    await page.keyboard.press('Enter');
  };
  await pressMod(page, 'Home');
  await go();
  await expect(editor(page)).toBeFocused();
  await expect(editor(page).getByText('Regreso')).toBeInViewport();

  await pressMod(page, 'e');
  const preview = page.getByRole('region', { name: 'Vista previa' });
  await expect(preview).toBeFocused();
  await expect(editor(page)).toBeHidden();
  await page.keyboard.press('Home');
  await expect(preview.getByRole('heading', { name: 'Viaje' })).toBeInViewport();
  await go();
  await expect(preview.getByRole('heading', { name: 'Regreso' })).toBeInViewport();
});

test('los atajos cambian de vista y no abren nada del navegador', async ({ page }) => {
  await editor(page).focus();
  await pressMod(page, '2');
  await expect(page.getByRole('radio', { name: 'Vista previa' })).toBeChecked();
  await pressMod(page, '1');
  await expect(page.getByRole('radio', { name: 'Editor' })).toBeChecked();
  await expect(editor(page)).toBeFocused();
  if (!isWide(page)) return;
  await pressMod(page, '3');
  await expect(page.getByRole('radio', { name: 'Dividido' })).toBeChecked();
});

test('WikiLinks: autocompletado, navegación, creación y enlaces entrantes', async ({ page }) => {
  await createBlank(page, 'Origen');
  await editor(page).focus();
  await page.keyboard.type('Ver [[bien');
  await expect(page.getByRole('option', { name: 'Bienvenida' })).toBeVisible();
  // CodeMirror ignora las teclas durante un instante tras mostrar la lista.
  await page.waitForTimeout(150);
  await page.keyboard.press('Enter');
  await expect(editor(page)).toHaveText('Ver [[Bienvenida]]');
  await page.keyboard.type(' y [[Nueva');
  await page.keyboard.press('Escape');
  await expect(editor(page)).toHaveText('Ver [[Bienvenida]] y [[Nueva]]');

  await pressMod(page, '2');
  const preview = page.getByRole('region', { name: 'Vista previa' });
  await expect(preview.getByRole('link', { name: 'Nueva' })).toHaveClass(/md-wikilink-missing/);
  await preview.getByRole('link', { name: 'Nueva' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Crear', exact: true }).click();
  await expect(page).toHaveTitle('Nueva - Markdown Studio');

  await command(page, 'enlaces entrantes');
  await page.getByRole('button', { name: 'Ver [[Bienvenida]] y [[Nueva]]' }).click();
  await expect(page).toHaveTitle('Origen - Markdown Studio');
  await pressMod(page, '1');
  await expect(editor(page)).toBeFocused();
  if (isWide(page)) {
    await editor(page).getByText('Bienvenida').click({ modifiers: [modifier(page)] });
  } else {
    await page.keyboard.press('Home');
    for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight');
    await command(page, 'enlace del cursor');
  }
  await expect(page).toHaveTitle('Bienvenida - Markdown Studio');
});

test('al renombrar un documento, los enlaces lo siguen', async ({ page }) => {
  await createBlank(page, 'Origen');
  await write(page, 'Ver [[Bienvenida|la portada]] y `[[Bienvenida]]`');
  await pressMod(page, 'p');
  await page.getByRole('option').filter({ hasText: 'Bienvenida' }).first().click();
  await expect(page).toHaveTitle('Bienvenida - Markdown Studio');
  await command(page, 'renombrar');
  await page.getByLabel('Nombre').fill('Portada');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Se han actualizado los enlaces de 1 documento.')).toBeVisible();
  await command(page, 'enlaces entrantes');
  await page.getByRole('button', { name: 'Ver [[Portada|la portada]] y `[[Bienvenida]]`' }).click();
  await expect(page).toHaveTitle('Origen - Markdown Studio');
});

test('las propiedades cambian el documento, se deshacen y no salen en la vista previa', async ({ page }) => {
  // Corto: CodeMirror solo dibuja las líneas que se ven.
  await write(page, '---\ntitle: Viaje\ntags: [mar, 2026]\n---\n\n# Viaje');
  await page.getByText('Propiedades', { exact: true }).click();
  const title = page.getByRole('textbox', { name: 'title' });
  await title.fill('Costa: verano');
  await title.press('Enter');
  await expect(editor(page)).toContainText('title: "Costa: verano"');
  await page.getByRole('button', { name: 'Quitar tags' }).click();
  await expect(editor(page)).not.toContainText('tags');
  await editor(page).focus();
  await pressMod(page, 'z');
  await expect(page.getByRole('textbox', { name: 'tags' })).toHaveValue('mar, 2026');
  await pressMod(page, '2');
  const preview = page.getByRole('region', { name: 'Vista previa' });
  await expect(preview.getByRole('heading', { name: 'Viaje' })).toBeVisible();
  await expect(preview).not.toContainText('Costa');
});

test('un lenguaje poco común también se colorea', async ({ page }) => {
  await write(page, '```cobol\nMOVE 1 TO X.\n```');
  await pressMod(page, '2');
  await expect(page.locator('.pane-preview [class^="tok-"]').first()).toBeVisible();
});
