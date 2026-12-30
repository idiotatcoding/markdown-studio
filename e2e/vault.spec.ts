import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { pasteImage, preparePage, pressMod } from './browser';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

const editor = (page: Page) => page.getByRole('textbox', { name: 'Editor de Markdown' });
const list = (page: Page) => page.getByRole('list', { name: 'Documentos' });
const isWide = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

/** En el modo Android, CodeMirror tarda un momento en leer la selección que hace `fill`. */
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

async function closeMenu(page: Page) {
  if (!isWide(page)) await page.keyboard.press('Escape');
}

async function saved(page: Page) {
  await pressMod(page, 's');
  await expect(page.getByText('Guardado.', { exact: true })).toBeVisible();
}

async function create(page: Page, name: string, text: string) {
  await openMenu(page);
  await page.getByRole('button', { name: 'Nuevo' }).click();
  await page.getByRole('menuitem', { name: 'En blanco' }).click();
  await expect(editor(page)).toHaveText('Escribe en Markdown');
  // Mientras se cierra el menú, lo que se escribiera se perdería.
  await expect(editor(page)).toBeFocused();
  await write(page, text);
  await openMenu(page);
  await action(page, 'Sin título', 'Renombrar');
  await page.getByLabel('Nombre').fill(name);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** Con el menú lateral ya abierto en móvil. */
async function action(page: Page, document: string, name: string) {
  await page.getByRole('button', { name: `Acciones de ${document}`, exact: true }).click();
  await page.getByRole('menuitem', { name }).click();
}

async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations).toEqual([]);
}

async function expectInside(page: Page, locator: Locator) {
  const box = await locator.boundingBox();
  const size = page.viewportSize();
  if (!box || !size) throw new Error('No es visible');
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(size.width);
  expect(box.y + box.height).toBeLessThanOrEqual(size.height);
}

let problems: string[] = [];

test.beforeEach(async ({ page }) => {
  problems = await preparePage(page);
  await page.goto('/');
  await expect(editor(page)).toContainText('Te damos la bienvenida');
});

test.afterEach(() => {
  expect(problems).toEqual([]);
});

test('un documento nuevo a partir de una plantilla', async ({ page }) => {
  await openMenu(page);
  await page.getByRole('button', { name: 'Nuevo' }).click();
  await page.getByRole('menuitem', { name: 'Desde una plantilla' }).click();
  const search = page.getByRole('combobox', { name: 'Buscar una plantilla' });
  const options = page.getByRole('dialog').getByRole('option');
  await expect(search).toBeFocused();
  await expect(options).toHaveCount(15);
  await expectNoViolations(page);
  await page.keyboard.type('acta');
  await expect(options).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(editor(page)).toContainText('# Acta de reunión');
  await expect(editor(page)).toBeFocused();
});

test('lo escrito sigue ahí aunque se recargue al instante', async ({ page }) => {
  await write(page, 'primera');
  await page.keyboard.type(' y segunda');
  await page.reload();
  await expect(editor(page)).toHaveText('primera y segunda');
  await editor(page).focus();
  await pressMod(page, 'End');
  await page.keyboard.type(' y tercera');
  await page.goto('about:blank');
  await page.goto('/');
  await expect(editor(page)).toHaveText('primera y segunda y tercera');
});

test('dos pestañas comparten los cambios y el borrado', async ({ page, context }) => {
  const other = await context.newPage();
  await other.goto('/');
  await write(page, 'desde la primera');
  await expect(editor(other)).toHaveText('desde la primera');
  await create(page, 'Compartido', 'texto');
  await openMenu(other);
  await expect(other.getByRole('button', { name: 'Acciones de Compartido' })).toBeVisible();
  await other.close();
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`menús, ventanas y avisos sin fallos de accesibilidad (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await create(page, 'Diario', 'uno\ndos');
    await openMenu(page);
    await action(page, 'Diario', 'Etiquetas');
    await page.getByRole('textbox', { name: 'Etiquetas' }).fill('casa, viaje');
    await page.keyboard.press('Enter');
    await openMenu(page);
    await action(page, 'Diario', 'Añadir a favoritos');
    await page.getByRole('button', { name: 'casa (1)' }).click();
    await expect(page.getByRole('button', { name: 'Limpiar filtros' })).toBeVisible();
    await expectNoViolations(page);
    const contrast = await new AxeBuilder({ page })
      .include('.sidebar-content')
      .withRules(['color-contrast-enhanced'])
      .analyze();
    expect(contrast.violations).toEqual([]);

    const trigger = page.getByRole('button', { name: 'Acciones de Diario' });
    await trigger.click();
    await expect(page.getByRole('menuitem', { name: 'Renombrar' })).toBeFocused();
    await expectInside(page, page.getByRole('menu'));
    await expectNoViolations(page);
    await page.keyboard.press('ArrowUp');
    await expect(page.getByRole('menuitem', { name: 'Enviar a la papelera' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await trigger.click();
    await trigger.click();
    await expect(page.getByRole('menu')).toHaveCount(0);

    await action(page, 'Diario', 'Historial');
    await page.getByRole('button', { name: 'Guardar versión ahora' }).click();
    await expect(page.getByText('Versión guardada.')).toBeVisible();
    await page.keyboard.press('Escape');
    await write(page, 'uno\ntres');
    await openMenu(page);
    await action(page, 'Diario', 'Historial');
    await expect(page.locator('ins')).toHaveText('+ tres');
    await expectNoViolations(page);
    await page.keyboard.press('Escape');

    await pressMod(page, 'Shift+F');
    await expect(page.getByRole('searchbox')).toBeFocused();
    await page.keyboard.type('tres');
    await page.getByRole('checkbox', { name: 'Reemplazar' }).check();
    await page.getByRole('textbox', { name: 'Reemplazar por' }).fill('cuatro');
    await expect(page.locator('ins')).toHaveText('cuatro');
    await expectNoViolations(page);
    await page.keyboard.press('Escape');

    for (const name of ['Backup de bóveda', 'Diagnóstico']) {
      await openMenu(page);
      if (name === 'Diagnóstico') {
        await page.getByRole('button', { name: 'Ajustes y sincronización' }).click();
      }
      await page.getByRole('button', { name }).click();
      const dialog = page.getByRole('dialog', { name });
      await expect(dialog.locator('.button').first()).toBeVisible();
      await expectNoViolations(page);
      await page.keyboard.press('Escape');
    }

    await openMenu(page);
    await action(page, 'Diario', 'Enviar a la papelera');
    await closeMenu(page);
    await expect(page.getByRole('alert')).toContainText('papelera');
    await page.getByRole('alert').getByRole('button', { name: 'Borrar' }).click();
    await expect(page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar' })).toBeFocused();
    await expectNoViolations(page);
    await page.getByRole('alertdialog').getByRole('button', { name: 'Borrar' }).click();
    await expect(editor(page)).toContainText('Te damos la bienvenida');
  });
}

test('importa archivos y carpetas, también al soltarlos', async ({ page }) => {
  const files = ['Bienvenida.md', 'otro.md'].map((name) => ({
    name,
    mimeType: 'text/markdown',
    buffer: Buffer.from(`# ${name}`),
  }));
  await openMenu(page);
  await page.locator('input[type=file]').first().setInputFiles(files);
  await expect(page.getByRole('dialog', { name: 'Resultado de la importación' })).toContainText(
    'Bienvenida: guardado como Bienvenida (2)',
  );
  await page.keyboard.press('Escape');
  await expect(editor(page)).toHaveText('# Bienvenida.md');

  await editor(page).evaluate((element) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(['soltado'], 'soltado.md'));
    element.dispatchEvent(
      new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }),
    );
  });
  await expect(editor(page)).toHaveText('soltado');
  await openMenu(page);
  await expect(page.getByRole('option', { name: 'Todos (4)' })).toBeAttached();
});

test('la búsqueda global abre el resultado seleccionado y no se bloquea', async ({
  page,
  browserName,
}) => {
  await create(page, 'Largo', `${'relleno\n'.repeat(300)}aguja ${'a'.repeat(40)}!\n`);
  await pressMod(page, 'Shift+F');
  await page.getByRole('searchbox').fill('(a+)+$');
  await page.getByRole('checkbox', { name: 'Expresión regular' }).check();
  await page.getByRole('checkbox', { name: 'Distinguir mayúsculas' }).check();
  // WebKit abandona por su cuenta una expresión tan costosa y da el resto de coincidencias.
  const end =
    browserName === 'webkit' ? /coincidencias? en|Sin resultados/ : 'La búsqueda tarda demasiado';
  await expect(page.getByText(end)).toBeVisible({ timeout: 8000 });

  await page.getByRole('checkbox', { name: 'Expresión regular' }).uncheck();
  await page.getByRole('searchbox').fill('aguja');
  await expect(page.locator('.search [role="status"]')).toHaveText('1 coincidencia en 1 documento.', {
    timeout: 8000,
  });
  await page.locator('.fragment', { hasText: 'aguja' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.cm-activeLine')).toContainText('aguja');
  await expect(page.locator('.cm-activeLine')).toBeInViewport();
  await page.keyboard.type('hilo');
  await expect(page.locator('.cm-activeLine')).toContainText('hilo ');
});

test('seleccionar texto y soltar fuera no cierra la ventana; pulsar fuera sí', async ({ page }) => {
  await openMenu(page);
  await action(page, 'Bienvenida', 'Renombrar');
  const dialog = page.getByRole('dialog', { name: 'Renombrar' });
  const field = dialog.getByRole('textbox');
  await field.fill('Nombre nuevo');
  const box = await field.boundingBox();
  if (!box) throw new Error('Sin campo');
  await page.mouse.move(box.x + 60, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(2, 2, { steps: 5 });
  await page.mouse.up();
  await expect(field).toHaveValue('Nombre nuevo');
  await page.mouse.click(2, 2);
  await expect(dialog).toHaveCount(0);
});

test('avisa en Safari de que puede borrar los documentos', async ({ page, browserName }) => {
  test.skip(browserName === 'firefox', 'Firefox falla si se hace pasar por Safari');
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'vendor', { value: 'Apple Computer, Inc.' });
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
    });
  });
  await page.reload();
  const notice = page.getByText(/Safari puede borrar tus documentos/);
  await expect(editor(page)).toBeVisible();
  await expect(notice).toHaveCount(0);
  await write(page, 'algo que perder');
  await expect(notice).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations).toEqual([]);
  await page.getByRole('button', { name: 'Entendido' }).click();
  await expect(notice).toHaveCount(0);
  await page.reload();
  await expect(editor(page)).toContainText('algo que perder');
  await expect(notice).toHaveCount(0);
});

test('el backup recupera documentos e imágenes en otro dispositivo', async ({ page, browser }) => {
  await write(page, 'foto: ');
  await pasteImage(editor(page));
  await expect(editor(page)).toContainText('asset:');
  await openMenu(page);
  await page.getByRole('button', { name: 'Backup de bóveda' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar backup' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^markdown-studio-\d{4}-\d\d-\d\d-\d\d-\d\d-\d\d\.json$/);
  const buffer = await readFile(await file.path());
  await expect(page.getByText(/Último backup/)).toBeVisible();

  const context = await browser.newContext({ locale: 'es-ES' });
  const other = await context.newPage();
  await other.goto('/');
  await openMenu(other);
  await other.getByRole('button', { name: 'Backup de bóveda' }).click();
  await other
    .getByLabel('Archivo de backup')
    .setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer });
  await expect(other.getByText('La suma SHA-256 es correcta.')).toBeVisible();
  await other.getByRole('button', { name: 'Importar backup' }).click();
  await expect(other.getByText('Imágenes añadidas: 1')).toBeVisible();
  const { violations } = await new AxeBuilder({ page: other }).withTags(WCAG).analyze();
  expect(violations).toEqual([]);
  await other.keyboard.press('Escape');
  await openMenu(other);
  await list(other).getByRole('button', { name: 'Bienvenida (2)', exact: true }).click();
  if (!isWide(other)) {
    // El menú se cierra cuando el documento ya está leído; hasta entonces tapa el resto.
    await expect(other.getByRole('dialog')).toHaveCount(0);
    await other.getByRole('radio', { name: 'Vista previa' }).check({ force: true });
  }
  await expect(other.getByRole('img', { name: 'foto' })).toHaveAttribute('src', /^blob:/);
  await context.close();
});

/** Un PNG de 1 x 1. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

test('inserta imágenes con el botón, con /imagen y al soltarlas', async ({ page }) => {
  await write(page, 'uno');
  const file = { name: 'mi foto.png', mimeType: 'image/png', buffer: PNG };
  const images = editor(page).getByText(/!\[mi foto\]\(asset:/);

  page.on('filechooser', (chooser) => void chooser.setFiles(file));
  await page.getByRole('button', { name: 'Imagen', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Imagen del dispositivo' }).click();
  await expect(images).toHaveCount(1);

  await page.keyboard.press('Enter');
  await page.waitForTimeout(100);
  await page.keyboard.type('/imagen');
  const option = page.getByRole('option', { name: /imagen/ });
  await expect(option).toBeVisible();
  // CodeMirror ignora Intro justo al aparecer la lista.
  await page.waitForTimeout(150);
  await page.keyboard.press('Enter');
  await expect(images).toHaveCount(2);

  await editor(page).evaluate((element, base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([bytes], 'mi foto.png', { type: 'image/png' }));
    const line = element.querySelector('.cm-line')?.getBoundingClientRect();
    element.dispatchEvent(
      new DragEvent('drop', {
        dataTransfer,
        bubbles: true,
        cancelable: true,
        clientX: (line?.left ?? 0) + 7,
        clientY: (line?.top ?? 0) + 10,
      }),
    );
  }, PNG.toString('base64'));
  await expect(editor(page).locator('.cm-line').first()).toContainText(/!\[.*!\[/);
});

test('un .zip con imágenes sale y vuelve a entrar igual', async ({ page, browser }) => {
  await openMenu(page);
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'Nota.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('# Con foto\n\n'),
  });
  await expect(editor(page)).toContainText('Con foto');
  await closeMenu(page);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Imagen', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Imagen del dispositivo' }).click();
  await (await chooser).setFiles({ name: 'mi (foto).png', mimeType: 'image/png', buffer: PNG });
  await expect(editor(page)).toContainText('asset:');

  await openMenu(page);
  await page.getByRole('button', { name: 'Backup de bóveda' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar .zip' }).click();
  const zip = await download;
  expect(zip.suggestedFilename()).toMatch(/\.zip$/);
  const buffer = await readFile(await zip.path());

  const context = await browser.newContext({ locale: 'es-ES' });
  const other = await context.newPage();
  await other.goto('/');
  await openMenu(other);
  await other
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name: 'todo.zip', mimeType: 'application/zip', buffer });
  // La bienvenida ya existe: el resultado lo cuenta.
  await expect(other.getByRole('dialog', { name: 'Resultado de la importación' })).toBeVisible();
  await other.keyboard.press('Escape');
  await openMenu(other);
  await list(other).getByRole('button', { name: 'Nota', exact: true }).click();
  await expect(editor(other)).toContainText(/!\[.*\]\(asset:/);
  if (!isWide(other)) {
    await expect(other.getByRole('dialog')).toHaveCount(0);
    await other.getByRole('radio', { name: 'Vista previa' }).check({ force: true });
  }
  const image = other.locator('.md-content img');
  await expect(image).toHaveAttribute('src', /^blob:/);
  await expect(image).toHaveJSProperty('naturalWidth', 1);
  await context.close();
});

test('un backup con contraseña solo se abre con ella', async ({ page }) => {
  await write(page, 'muy secreto');
  await openMenu(page);
  await page.getByRole('button', { name: 'Backup de bóveda' }).click();
  await page.getByLabel('Incluir el historial de versiones').check();
  await page.getByLabel('Proteger con contraseña').check();
  await page.getByLabel('Contraseña', { exact: true }).fill('una clave larga');
  await page.getByLabel('Repite la contraseña').fill('otra');
  await page.getByRole('button', { name: 'Descargar backup' }).click();
  await expect(page.getByText('Las contraseñas no coinciden.')).toBeVisible();
  await expectNoViolations(page);
  await page.getByLabel('Repite la contraseña').fill('una clave larga');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar backup' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.backup$/);
  const buffer = await readFile(await file.path());
  expect(buffer.includes('secreto')).toBe(false);

  await page
    .getByLabel('Archivo de backup')
    .setInputFiles({ name: 'x.backup', mimeType: '', buffer });
  await page.getByLabel('Contraseña de este backup').fill('mala');
  await page.getByRole('button', { name: 'Abrir', exact: true }).click();
  await expect(page.getByText(/La contraseña no es correcta/)).toBeVisible();
  await page.getByLabel('Contraseña de este backup').fill('una clave larga');
  await page.getByRole('button', { name: 'Abrir', exact: true }).click();
  await expect(page.getByText('La suma SHA-256 es correcta.')).toBeVisible();
  await expectNoViolations(page);
});

test('la lista larga se recorre con el teclado y el ratón', async ({ page }) => {
  await openMenu(page);
  await page.locator('input[type=file]').first().setInputFiles(
    Array.from({ length: 300 }, (_, n) => ({
      name: `doc ${String(n).padStart(3, '0')}.md`,
      mimeType: 'text/markdown',
      buffer: Buffer.from(String(n)),
    })),
  );
  await expect(page.getByText('300 documentos importados.')).toBeVisible();
  await openMenu(page);
  const rows = list(page).getByRole('listitem');
  await expect(rows.first()).toBeVisible();
  expect(await rows.count()).toBeLessThan(60);
  await rows.first().getByRole('button').first().focus();
  for (let i = 0; i < 60; i++) await page.keyboard.press('Tab');
  await expect(list(page).locator(':focus')).toBeInViewport();
  await page.locator('.doc-list').evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(page.locator('[aria-posinset="301"]')).toBeInViewport();
});

test('sin scroll horizontal con nombres largos y todos los filtros', async ({ page }) => {
  await create(page, 'nombre-larguísimo-'.repeat(10), 'x');
  await openMenu(page);
  const size = page.viewportSize();
  for (const width of isWide(page) ? [1024, 1280] : [320, size?.width ?? 0]) {
    await page.setViewportSize({ width, height: size?.height ?? 800 });
    const overflow = await page.evaluate(() =>
      [document.documentElement, ...document.querySelectorAll('.sidebar, .dialog-panel, .doc-list')].map(
        (element) => element.scrollWidth - element.clientWidth,
      ),
    );
    expect(Math.max(...overflow), `ancho ${width}`).toBe(0);
  }
  for (const control of await page.locator('.sidebar-content :is(button, select)').all()) {
    const box = await control.boundingBox();
    if (box) expect(box.height).toBeGreaterThanOrEqual(36);
  }
});

test('Ctrl+S guarda y Ctrl+F busca en el documento desde el primer momento', async ({ page }) => {
  await write(page, 'hola');
  await saved(page);
  await editor(page).focus();
  await pressMod(page, 'f');
  await expect(page.getByRole('textbox', { name: 'Buscar' })).toBeFocused();
});

test('carpetas en árbol: plegar, cambiar el nombre y mover varios a la vez', async ({ page }) => {
  const files = ['acta', 'plan', 'suelto'].map((name) => ({
    name: `${name}.md`,
    mimeType: 'text/markdown',
    buffer: Buffer.from(`# ${name}\n`),
  }));
  await openMenu(page);
  await page.locator('input[type=file]').first().setInputFiles(files);
  await expect(editor(page)).toHaveText('# acta');
  await openMenu(page);

  await page.getByRole('button', { name: 'Opciones de la lista' }).click();
  await page.getByRole('menuitem', { name: 'Seleccionar varios' }).click();
  for (const name of ['acta', 'plan']) await list(page).getByRole('checkbox', { name }).click();
  await expect(page.getByText('2 seleccionados')).toBeVisible();
  await expectNoViolations(page);
  await page.getByRole('button', { name: 'Mover', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Carpeta').fill('curro/2026');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await openMenu(page);
  await expect(page.getByText(/seleccionado/)).toHaveCount(0);
  const folder = list(page).getByRole('button', { name: 'curro (2)' });
  await expect(folder).toHaveAttribute('aria-expanded', 'true');
  await expectNoViolations(page);
  await action(page, 'curro', 'Renombrar carpeta');
  await page.getByRole('dialog').getByLabel('Carpeta').fill('trabajo');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await openMenu(page);
  await list(page).getByRole('button', { name: 'trabajo (2)' }).click();
  await expect(list(page).getByRole('button', { name: 'plan', exact: true })).toHaveCount(0);
  await expect(list(page).getByRole('button', { name: 'suelto', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Opciones de la lista' }).click();
  await page.getByRole('menuitemcheckbox', { name: 'Ordenar por nombre' }).click();
  await page.reload();
  await openMenu(page);
  await expect(list(page).getByRole('listitem')).toContainText(['trabajo', 'Bienvenida', 'suelto']);
});
