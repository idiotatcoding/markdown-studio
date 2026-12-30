import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { pasteImage, preparePage, pressMod } from './browser';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const PRESETS = ['Cuaderno suizo', 'Grotesco', 'Mínimo', 'Imprenta', 'Alternativo'];
const DOCUMENT = `# Informe

## Sección

Texto con **negrita**, [enlace](https://example.com), [interno](#sección) y \`código\`[^1].

[^1]: Nota al pie.

- [x] hecha

> [!WARNING]
> aviso con [enlace](https://example.com)

> cita

| Izquierda | Centro | Derecha |
| :-------- | :----: | ------: |
| a         |   b    |       c |

\`\`\`js
// comentario
const suma = (a, b) => a + 10 + "texto";
class Uno extends Dos {}
\`\`\`

$$
\\sqrt{x}
$$

\`\`\`mermaid
flowchart LR
  A[Uno] --> B[Dos]
\`\`\`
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

async function openMenu(page: Page) {
  if (!isWide(page)) await page.getByRole('button', { name: 'Abrir menú' }).click();
}

async function openThemes(page: Page) {
  await openMenu(page);
  const section = page.locator('.sidebar-themes');
  if ((await section.getAttribute('open')) === null) await section.locator('summary').click();
  await expect(page.getByRole('radio', { name: 'Imprenta' })).toBeAttached();
}

async function openExport(page: Page, format: string) {
  await openMenu(page);
  await page.getByRole('button', { name: 'Exportar' }).click();
  await page.getByRole('radio', { name: format }).check();
}

const runExport = (page: Page) =>
  page.getByRole('dialog').getByRole('button', { name: 'Exportar' }).click();

async function expectNoViolations(page: Page, include?: string) {
  const builder = new AxeBuilder({ page }).withTags(WCAG);
  const { violations } = await (include ? builder.include(include) : builder).analyze();
  expect(violations).toEqual([]);
}

/** Bloques anchos sin acceso con el teclado. La aplicación los mide tras una pausa de 150 ms. */
const unreachable = (page: Page) =>
  page.locator('.pane-preview').evaluate(
    (pane) =>
      [...pane.querySelectorAll('.md-code pre, .md-table, .md-math-display')].filter(
        (block) => block.scrollWidth > block.clientWidth && !block.hasAttribute('tabindex'),
      ).length,
  );

let problems: string[] = [];

test.beforeEach(async ({ page }) => {
  problems = await preparePage(page);
  await page.goto('/');
  await expect(editor(page)).toContainText('Te damos la bienvenida');
});

test.afterEach(() => {
  expect(problems).toEqual([]);
});

test('los temas de serie se leen y se escriben bien de día y de noche', async ({ page }) => {
  test.skip(!isWide(page), 'El tema es el mismo en cualquier ancho');
  await write(page, DOCUMENT);
  await expect(page.locator('.md-diagram svg')).toBeVisible();
  const select = page.getByRole('combobox', { name: 'Tema del documento' });
  const paper = (pane: string) =>
    page.locator(pane).evaluate((element) => getComputedStyle(element).backgroundColor);
  for (const name of PRESETS) {
    await select.selectOption({ label: name });
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      for (const pane of ['.pane-preview', '.pane-editor']) {
        await expect(page.locator(pane)).toHaveCSS('color-scheme', colorScheme);
        await expect.poll(() => unreachable(page)).toBe(0);
        await expectNoViolations(page, pane);
      }
      expect(await paper('.pane-editor')).toBe(await paper('.pane-preview'));
    }
  }
  await expect(page.locator('.cm-scroller')).toHaveCSS('font-family', /Courier Prime/);
  await pressMod(page, 's');
  await page.reload();
  await expect(select).toHaveValue('alternativo');
  // La miniatura del tema en uso queda a la vista, aunque sea la última.
  const section = page.locator('.sidebar-themes');
  if ((await section.getAttribute('open')) === null) await section.locator('summary').click();
  await expect(page.locator('.theme-option', { hasText: 'Alternativo' })).toBeInViewport({ ratio: 1 });
});

test('Imprenta va en dos columnas si caben y no descoloca el scroll', async ({ page }) => {
  test.skip(!isWide(page), 'En el móvil va en una');
  // El editor solo pinta lo cercano: cada párrafo dice su apartado, por si el título queda lejos.
  const sections = Array.from({ length: 40 }, (_, n) =>
    `## Sección ${n}\n\n${`Sección ${n} ${'párrafo '.repeat(50)}\n\n`.repeat(4)}`,
  );
  await write(page, sections.join(''));
  await page.getByRole('combobox', { name: 'Tema del documento' }).selectOption({ label: 'Imprenta' });
  const preview = page.locator('.pane-preview');
  const columns = () =>
    preview.evaluate((pane) => {
      const blocks = [...pane.querySelectorAll('.md-block')].slice(1, 5);
      // WebKit añade a veces trozos vacíos en la primera columna: solo cuenta lo que se ve.
      const left = (block: Element) =>
        [...block.getClientRects()].find(({ width, height }) => width > 0 && height > 0)?.left ?? 0;
      return new Set(blocks.map((block) => Math.round(left(block)))).size;
    });
  await expect.poll(columns).toBe(2);
  // El mismo apartado arriba en los dos paneles, aunque los párrafos vuelvan a subir.
  // Se miden los bloques: medir un título sin pintar obliga a calcularlo, y Firefox avisa.
  const top = (pane: string, items: string) =>
    page.locator(pane).evaluate((element, selector) => {
      const edge = element.getBoundingClientRect().top + 80;
      const passed = [...element.querySelectorAll(selector)].filter(
        (item) => /Sección/.test(item.textContent) && item.getBoundingClientRect().top <= edge,
      );
      return Number(/\d+/.exec(passed.at(-1)?.textContent ?? '')?.[0] ?? -1);
    }, items);
  await page.waitForTimeout(500);
  for (const part of [0.5, 0.8, 0.3]) {
    await page.locator('.cm-scroller').evaluate((element, fraction) => {
      element.scrollTop = element.scrollHeight * fraction;
    }, part);
    await expect
      .poll(async () => Math.abs((await top('.cm-scroller', '.cm-line')) - (await top('.pane-preview', '.md-block:has(h2)'))))
      .toBeLessThanOrEqual(1);
  }
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`miniaturas y ventanas sin fallos de accesibilidad (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await openThemes(page);
    await expectNoViolations(page);
    const contrast = await new AxeBuilder({ page })
      .include('.sidebar-content')
      .withRules(['color-contrast-enhanced'])
      .analyze();
    expect(contrast.violations).toEqual([]);

    await page.getByRole('button', { name: 'Personalizar tema' }).click();
    await page.getByRole('textbox', { name: 'Texto', exact: true }).fill('#aaaaaa');
    await expect(page.getByText(/Contraste bajo en «Texto»/)).toBeVisible();
    await page.getByRole('textbox', { name: 'Acento', exact: true }).fill('nada');
    // La muestra tiene a propósito el contraste bajo del que se avisa.
    const { violations } = await new AxeBuilder({ page })
      .withTags(WCAG)
      .exclude('.theme-sample')
      .analyze();
    expect(violations).toEqual([]);
    const overflow = await page
      .getByRole('dialog')
      .evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(overflow).toBe(0);
    await page.keyboard.press('Escape');

    await openExport(page, 'Markdown (.md)');
    await expectNoViolations(page);
  });
}

test('un tema propio se guarda, se exporta, se importa y se elimina', async ({ page }) => {
  await openThemes(page);
  await page.getByRole('button', { name: 'Personalizar tema' }).click();
  await page.getByLabel('Nombre').fill('Propio');
  await page.getByRole('textbox', { name: 'Fondo', exact: true }).fill('rgb(10, 20, 30)');
  await page.getByRole('textbox', { name: 'Texto', exact: true }).fill('#ffffff');
  await page.getByLabel('Tamaño del texto').fill('20');
  await page.getByRole('button', { name: 'Guardar como tema nuevo' }).click();
  await expect(page.getByText('Tema «Propio» guardado.')).toBeVisible();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar JSON' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('Propio.json');
  const text = await readFile(await file.path(), 'utf8');
  const upload = (content: string) =>
    page.getByLabel('Archivo de tema').setInputFiles({
      name: 'tema.json',
      mimeType: 'application/json',
      buffer: Buffer.from(content),
    });
  await upload(text.replace('#0a141e', '#ffffff'));
  await expect(page.getByRole('alert')).toContainText('SHA-256');
  await upload(text);
  await expect(page.getByText('Tema «Propio (2)» guardado.')).toBeVisible();
  await page.getByRole('button', { name: 'Eliminar tema' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar tema' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await openMenu(page);
  await expect(page.locator('.sidebar-themes summary')).toHaveText('Tema: Cuaderno suizo');
  await openThemesIfClosed(page);
  await page.locator('.theme-option', { hasText: 'Propio' }).click();
  await expect(page.locator('.sidebar-themes summary')).toHaveText('Tema: Propio');
  if (!isWide(page)) {
    await page.keyboard.press('Escape');
    await page.getByRole('radio', { name: 'Vista previa' }).check({ force: true });
  }
  await expect(page.locator('.pane-preview')).toHaveCSS('background-color', 'rgb(10, 20, 30)');
  await expect(page.locator('.pane-preview .md-content')).toHaveCSS('font-size', '20px');
});

async function openThemesIfClosed(page: Page) {
  const section = page.locator('.sidebar-themes');
  if ((await section.getAttribute('open')) === null) await section.locator('summary').click();
}

test('el .html se abre solo, sin conexión ni scripts', async ({ page, browser }) => {
  await write(page, `${DOCUMENT}\n<script>window.pwned=1</script>\n\nfoto: `);
  await pressMod(page, 'End');
  await pasteImage(editor(page));
  await expect(page.getByText('foto.png').or(page.getByText('asset:')).first()).toBeAttached();
  await openExport(page, 'Página web');
  await page.getByLabel('Nombre del archivo').fill('mi/informe.md');
  const download = page.waitForEvent('download');
  await runExport(page);
  const file = await download;
  expect(file.suggestedFilename()).toBe('mi-informe.html');
  await expect(page.getByText('mi-informe.html exportado.')).toBeVisible();

  const context = await browser.newContext({ offline: true });
  const other = await context.newPage();
  const messages: string[] = [];
  other.on('console', (message) => messages.push(message.text()));
  other.on('request', (request) => {
    if (!/^(about|data):/.test(request.url())) messages.push(request.url());
  });
  await other.setContent(await readFile(await file.path(), 'utf8'));
  // Sin conexión, las fuentes del tema solo pueden salir del propio archivo.
  await expect
    .poll(() =>
      other.evaluate(() => [...document.fonts].filter(({ status }) => status === 'loaded').length),
    )
    .toBeGreaterThan(0);
  await expect(other).toHaveTitle('mi-informe');
  await expect(other.locator('td').nth(1)).toHaveCSS('text-align', 'center');
  await expect(other.locator('td').nth(2)).toHaveCSS('text-align', 'right');
  await expect(other.locator('math')).toBeVisible();
  await expect(other.locator('.md-diagram svg')).toBeVisible();
  await expect(other.getByRole('img', { name: 'foto' })).toHaveJSProperty('naturalWidth', 8);
  expect(await other.evaluate(() => 'pwned' in window)).toBe(false);
  const overflow = await other.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  await expectNoViolations(other);
  expect(messages).toEqual([]);
  await context.close();
});

test('el PDF solo lleva el documento, en A4 y con texto seleccionable', async ({
  page,
  browserName,
}) => {
  await write(page, `${DOCUMENT}\n${'Párrafo de relleno.\n\n'.repeat(60)}`);
  await page.evaluate(() => {
    window.print = () => {
      document.documentElement.dataset.printed = document.title;
    };
  });
  await openExport(page, 'PDF');
  await runExport(page);
  await expect(page.locator('html')).toHaveAttribute('data-printed', 'Bienvenida');

  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.app')).toBeHidden();
  const printed = page.locator('.print-root');
  await expect(printed.getByRole('heading', { name: 'Informe' })).toBeVisible();
  await expect(printed.locator('.md-code')).toHaveCSS('break-inside', 'avoid');
  // La raíz de KaTeX es un SVG con medidas propias: otra hoja de estilos podría anularlas.
  const root = await printed.locator('.katex svg').first().boundingBox();
  expect(root?.height).toBeGreaterThan(10);
  // Solo Chromium genera el PDF desde una prueba.
  if (browserName === 'chromium') {
    const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
    const pages = [...pdf.matchAll(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/g)];
    expect(pages.length).toBeGreaterThan(1);
    for (const [, width, height] of pages) {
      expect(Number(width)).toBeCloseTo(595, -1);
      expect(Number(height)).toBeCloseTo(842, -1);
    }
    expect(pdf).toContain('/URI (https://example.com/)');
    expect(pdf).toContain('/Font');
  }

  await page.emulateMedia({ media: 'screen' });
  await page.keyboard.press('Escape');
  await expect(printed).toHaveCount(0);
  await expect(page).toHaveTitle('Bienvenida - Markdown Studio');
});

test('copia con formato, con el diagrama como imagen, y en Markdown', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Solo Chromium deja leer el portapapeles en las pruebas');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const text = '# Hola\n\nEn **negrita**.\n\n```mermaid\nflowchart LR\n A --> B\n```\n';
  await write(page, text);
  await openExport(page, 'Página web');
  await page.getByRole('button', { name: 'Copiar con formato' }).click();
  await expect(page.getByText('Copiado. Ya puedes pegarlo.')).toBeVisible();
  const [html, plain] = await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read();
    const read = async (type: string) => (await item?.getType(type))?.text();
    return [await read('text/html'), await read('text/plain')];
  });
  expect(html).toContain('<strong>negrita</strong>');
  expect(html).toMatch(/<img[^>]+src="data:image\/png;base64,/);
  expect(plain?.trim()).toBe(text.trim());
});

test('comparte el archivo y, si el permiso caduca, espera a otra pulsación', async ({ page }) => {
  await page.evaluate(() => {
    const shared: unknown[] = [];
    let attempts = 0;
    Object.assign(window, { shared });
    // Las pruebas no abren el diálogo del sistema. Como Chrome, sin archivos `.md`.
    Object.defineProperty(navigator, 'canShare', {
      value: ({ files }: ShareData) => !files?.some(({ name }) => !name.endsWith('.html')),
    });
    Object.defineProperty(navigator, 'share', {
      value: ({ files, text }: ShareData) => {
        if (attempts++ === 0) return Promise.reject(new DOMException('', 'NotAllowedError'));
        shared.push(text ?? files?.map(({ name, type }) => `${name} ${type}`));
        return Promise.resolve();
      },
    });
  });
  await write(page, '# Para enviar');
  await openExport(page, 'Página web');
  const dialog = page.getByRole('dialog');
  const share = dialog.getByRole('button', { name: 'Compartir', exact: true });
  await share.click();
  await expect(page.getByText(/El archivo está listo/)).toBeVisible();
  await share.click();
  await expect(page.getByText(/El archivo está listo/)).toHaveCount(0);
  await dialog.getByRole('radio', { name: /Markdown \(\.md\)/ }).check();
  await share.click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { shared: unknown[] }).shared))
    .toEqual([['Bienvenida.html text/html'], '# Para enviar']);
  await dialog.getByRole('radio', { name: 'PDF' }).check();
  await expect(share).toHaveCount(0);
});

test('la exportación de un documento largo se puede cancelar', async ({ page }) => {
  // Largo de sobra: Firefox prepara mil bloques en medio segundo y el clic podía llegar tarde.
  const code = Array.from({ length: 4000 }, (_, n) => `\`\`\`js\nconst x${n} = ${n};\n\`\`\``);
  await openMenu(page);
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'largo.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(code.join('\n\n')),
  });
  await expect(page).toHaveTitle('largo - Markdown Studio');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await openExport(page, 'Página web');
  await runExport(page);
  await page.getByRole('button', { name: 'Cancelar exportación' }).click();
  await expect(page.getByText('Exportación cancelada.')).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Exportar' })).toBeFocused();
});
