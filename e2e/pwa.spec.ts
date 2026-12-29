import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

const editor = (page: Page) => page.getByRole('textbox', { name: 'Editor de Markdown' });
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 600;
const isWide = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

// Cada prueba descarga la aplicación entera para usarla sin conexión.
test.describe.configure({ timeout: 90_000 });
test.use({ serviceWorkers: 'allow' });

/** El service worker ha guardado todos los archivos y controla la página. */
async function readyOffline(page: Page) {
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated', null, {
    timeout: 60_000,
  });
}

/** Y también lo que solo hace falta en algunos documentos. En una pantalla táctil hay que pedirlo. */
async function everythingOffline(page: Page) {
  await readyOffline(page);
  await openSettings(page);
  const done = page.getByText(/la aplicación entera funciona sin conexión/);
  const button = page.getByRole('button', { name: /^Descargar todo/ });
  if (await page.evaluate(() => matchMedia('(hover: none) and (pointer: coarse)').matches)) {
    await button.click();
  }
  await expect(done).toBeVisible({ timeout: 60_000 });
  await page.keyboard.press('Escape');
}

async function openSettings(page: Page) {
  if (!isWide(page)) await page.getByRole('button', { name: 'Abrir menú' }).click();
  await page.getByRole('button', { name: /^Ajustes/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Uso sin conexión' })).toBeVisible();
}

async function write(page: Page, text: string) {
  await editor(page).focus();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(text);
}

const showPreview = async (page: Page) => {
  if (!isWide(page)) await page.getByRole('radio', { name: 'Vista previa' }).check({ force: true });
};

test('el manifest permite instalar la aplicación y abrir archivos .md', async ({ page, request }) => {
  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = (await (await request.get(href ?? '')).json()) as {
    display: string;
    theme_color: string;
    background_color: string;
    icons: { src: string; sizes: string }[];
    file_handlers: unknown;
  };
  expect(manifest).toMatchObject({
    display: 'standalone',
    theme_color: '#1d6fe2',
    background_color: '#1b2432',
    file_handlers: [{ action: '/', accept: { 'text/markdown': ['.md', '.markdown'] } }],
  });
  expect(manifest.icons.map(({ sizes }) => sizes)).toEqual(['192x192', '512x512', '512x512', 'any']);
  for (const { src, sizes } of manifest.icons) {
    const response = await request.get(src);
    expect(response.ok()).toBe(true);
    if (!src.endsWith('.png')) continue;
    // Ancho y alto de la cabecera del PNG.
    const body = await response.body();
    expect(`${body.readUInt32BE(16)}x${body.readUInt32BE(20)}`).toBe(sizes);
  }
  // Los criterios de instalación los decide el propio Chromium.
  const client = await page.context().newCDPSession(page);
  const { errors } = await client.send('Page.getAppManifest');
  expect(errors).toEqual([]);
});

test('sin conexión se abre, se escribe, se guarda y funciona todo', async ({ page, context }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto('/');
  await everythingOffline(page);
  await context.setOffline(true);
  await page.reload();

  // Nada de esto se había descargado antes: lenguaje, fórmula y diagrama.
  await write(page, '# Sin red\n\n```python\ndef f(): pass\n```\n\n$x^2$\n\n```mermaid\nflowchart LR\n A --> B\n```\n');
  await showPreview(page);
  const preview = page.getByRole('region', { name: 'Vista previa' });
  await expect(preview.getByRole('heading', { name: 'Sin red' })).toBeVisible();
  await expect(preview.locator('.tok-keyword').first()).toHaveText('def');
  await expect(preview.locator('.katex').first()).toBeVisible();
  await expect(preview.getByRole('img', { name: 'Diagrama' })).toBeVisible();

  await page.keyboard.press('ControlOrMeta+s');
  await expect(page.getByText('Guardado.', { exact: true })).toBeVisible();
  await page.reload();
  await showPreview(page);
  await expect(preview.getByRole('heading', { name: 'Sin red' })).toBeVisible();
  expect(problems).toEqual([]);
});

test('en un móvil solo se descarga lo básico, y lo que se usa se guarda', async ({
  page,
  context,
}) => {
  test.skip(!isPhone(page), 'En un ordenador se descarga todo');
  const saved = () =>
    page.evaluate(async () => {
      const urls = (await (await caches.open('extras')).keys()).map(({ url }) => url);
      return { count: urls.length, python: urls.some((url) => url.includes('/lang-python-')) };
    });
  await page.goto('/');
  await readyOffline(page);
  await write(page, '# Hola\n\n```python\ndef f(): pass\n```\n');
  await showPreview(page);
  const preview = page.getByRole('region', { name: 'Vista previa' });
  await expect(preview.locator('.tok-keyword').first()).toHaveText('def');
  await expect.poll(async () => (await saved()).python).toBe(true);
  expect((await saved()).count).toBeLessThan(20);

  await context.setOffline(true);
  await page.reload();
  await showPreview(page);
  await expect(preview.locator('.tok-keyword').first()).toHaveText('def');
  await page.getByRole('radio', { name: 'Editor' }).check({ force: true });
  await write(page, '# Sin red\n\n```mermaid\nflowchart LR\n A --> B\n```\n');
  await showPreview(page);
  await expect(preview.getByRole('heading', { name: 'Sin red' })).toBeVisible();
  await expect(preview.getByText(/el primer diagrama necesita descargarse/)).toBeVisible();
  await openSettings(page);
  await expect(page.getByRole('button', { name: /^Descargar todo \(\d/ })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).include('dialog').analyze();
  expect(violations).toEqual([]);
});

test('"Abrir con" copia el archivo y no lo repite si ya estaba', async ({ page }) => {
  await page.addInitScript(() => {
    const open = (name: string, text: string) =>
      consumer?.({ files: [{ getFile: () => Promise.resolve(new File([text], name)) }] });
    let consumer: ((params: unknown) => void) | undefined;
    Object.assign(window, { openWith: open });
    // Chromium ya tiene uno, de solo lectura.
    Object.defineProperty(window, 'launchQueue', {
      value: {
        setConsumer: (next: (params: unknown) => void) => {
          consumer = next;
          open('Notas del disco.md', '# Del disco');
        },
      },
    });
  });
  await page.goto('/');
  await expect(page).toHaveTitle('Notas del disco - Markdown Studio');
  await expect(editor(page)).toHaveText('# Del disco');
  await expect(page.getByText('Los cambios no se guardan en el archivo original.')).toBeVisible();

  const open = (text: string) =>
    page.evaluate((content) => {
      (window as unknown as { openWith: (name: string, text: string) => void }).openWith(
        'Notas del disco.md',
        content,
      );
    }, text);
  await open('# Otro texto');
  await expect(page).toHaveTitle('Notas del disco (2) - Markdown Studio');
  await page.keyboard.press('Escape');
  await open('# Del disco');
  await expect(page).toHaveTitle('Notas del disco - Markdown Studio');
});

test.describe('actualización', () => {
  let server: Server;
  let version = 1;
  const TYPES: Record<string, string> = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.woff2': 'font/woff2',
    '.webmanifest': 'application/manifest+json',
  };

  test.beforeEach(async () => {
    version = 1;
    server = createServer((request, response) => {
      const path = new URL(request.url ?? '/', 'http://localhost').pathname;
      const file = join('dist', path === '/' ? 'index.html' : path);
      if (!existsSync(file)) {
        response.writeHead(404).end();
        return;
      }
      response.setHeader('content-type', TYPES[extname(file)] ?? 'text/plain');
      if (path === '/sw.js') response.end(`${readFileSync(file, 'utf8')}\n// ${version}`);
      else createReadStream(file).pipe(response);
    });
    await new Promise<void>((resolve) => server.listen(0, resolve));
  });
  test.afterEach(() => {
    server.closeAllConnections();
    server.close();
  });

  test('avisa, espera a la persona y conserva el texto al actualizar', async ({ page }) => {
    await page.goto(`http://localhost:${(server.address() as AddressInfo).port}/`);
    await readyOffline(page);
    const notice = page.getByText('Nueva versión disponible');
    await expect(notice).toHaveCount(0);

    version = 2;
    await page.evaluate(async () => {
      Object.assign(window, { before: true });
      await (await navigator.serviceWorker.getRegistration())?.update();
    });
    await expect(notice).toBeVisible({ timeout: 60_000 });
    const { violations } = await new AxeBuilder({ page }).include('.notices').analyze();
    expect(violations).toEqual([]);

    // Se pulsa antes de que el autoguardado llegue a actuar.
    await write(page, 'texto recién escrito');
    await page.getByRole('button', { name: 'Actualizar' }).click();
    await page.waitForFunction(() => !('before' in window));
    await expect(editor(page)).toHaveText('texto recién escrito');
    await expect(notice).toHaveCount(0);
    expect(
      await page.evaluate(async () =>
        Boolean((await navigator.serviceWorker.getRegistration())?.waiting),
      ),
    ).toBe(false);
  });
});
