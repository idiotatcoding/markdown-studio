import { createHash } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { pasteImage } from './browser';
import { type Browser, type BrowserContext, expect, type Page, type Route, test } from '@playwright/test';

/**
 * Google no se puede usar en las pruebas: se sustituyen su script de acceso y la API de Drive. Lo
 * demás es real, también la CSP, el almacenamiento y las peticiones.
 */
const IDENTITY = `window.google = { accounts: { oauth2: {
  initTokenClient: (config) => ({
    requestAccessToken: () => setTimeout(() => config.callback({ access_token: 'prueba', expires_in: 3600 }), 0),
  }),
  hasGrantedAllScopes: () => true,
  // Como el script real: hace la petición y, si algo la impide, avisa con successful: false.
  revoke: (token, done) => fetch('https://oauth2.googleapis.com/revoke?token=' + token, { method: 'POST' })
    .then(({ ok }) => done({ successful: ok }), () => done({ successful: false })),
} } };`;
const CLIENT_ID = '123-abc.apps.googleusercontent.com';

interface File {
  id: string;
  name: string;
  description: string;
  /** Un byte por carácter: también puede ser una imagen. */
  bytes: string;
  content: string;
  mimeType: string;
  createdTime: string;
  trashed: boolean;
}

/** Lo que la aplicación usa de Drive. */
class DriveServer {
  files = new Map<string, File>();
  revoked: string[] = [];
  private count = 0;

  private view({ bytes, id, name, description, mimeType, createdTime, trashed }: File) {
    const sha256Checksum = createHash('sha256').update(bytes, 'latin1').digest('hex');
    return { id, name, description, mimeType, createdTime, trashed, sha256Checksum };
  }

  private save(id: string, patch: Partial<File>) {
    const file = {
      id,
      name: '',
      description: '',
      bytes: '',
      content: '',
      mimeType: '',
      createdTime: new Date(++this.count).toISOString(),
      trashed: false,
      ...this.files.get(id),
      ...patch,
    };
    this.files.set(id, file);
    return this.view(file);
  }

  handle = async (route: Route) => {
    const request = route.request();
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    expect(await request.headerValue('authorization')).toBe('Bearer prueba');
    const { pathname, searchParams } = new URL(request.url());
    const id = /\/files\/([^/]+)$/.exec(pathname)?.[1];
    const json = (body: unknown) => route.fulfill({ json: body, headers });

    if (pathname.endsWith('/about')) return json({ user: { permissionId: 'cuenta' } });
    if (pathname.endsWith('/generateIds')) return json({ ids: [`archivo-${++this.count}`] });
    if (pathname.startsWith('/upload/')) {
      const body = request.postDataBuffer()?.toString('latin1') ?? '';
      const [, meta = '', text = ''] = body.split(/\r\n?--markdown-studio-[\w-]+(?:--)?|^--markdown-studio-[\w-]+/);
      const part = (value: string) => value.slice(value.indexOf('\r\n\r\n') + 4);
      const utf8 = (value: string) => Buffer.from(value, 'latin1').toString('utf8');
      const metadata = JSON.parse(utf8(part(meta))) as Partial<File>;
      const bytes = part(text);
      return json(this.save(id ?? metadata.id ?? '', { ...metadata, bytes, content: utf8(bytes) }));
    }
    if (id && searchParams.get('alt') === 'media') {
      return route.fulfill({ body: Buffer.from(this.files.get(id)?.bytes ?? '', 'latin1'), headers });
    }
    if (request.method() !== 'GET') {
      return json(this.save(id ?? `carpeta-${++this.count}`, request.postDataJSON() as Partial<File>));
    }
    if (id) {
      const file = this.files.get(id);
      return file ? json(this.view(file)) : route.fulfill({ status: 404, headers });
    }
    const folders = searchParams.get('q')?.includes('mimeType') ?? false;
    const found = [...this.files.values()].filter(
      ({ mimeType, trashed }) => !trashed && mimeType.endsWith('.folder') === folders,
    );
    return json({ files: found.map((file) => this.view(file)) });
  };
}

const editor = (page: Page) => page.getByRole('textbox', { name: 'Editor de Markdown' });
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Ajustes' });

async function command(page: Page, name: string) {
  await page.keyboard.press('ControlOrMeta+k');
  await expect(page.getByRole('combobox', { name: 'Buscar un comando' })).toBeFocused();
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
}

async function write(page: Page, text: string) {
  await editor(page).focus();
  await page.keyboard.press('ControlOrMeta+a');
  await page.waitForTimeout(100);
  await page.keyboard.insertText(text);
  await page.keyboard.press('ControlOrMeta+s');
  await expect(page.getByText('Guardado.', { exact: true })).toBeVisible();
}

let contexts: BrowserContext[] = [];
let problems: string[] = [];

/** Otro navegador, con su propio almacenamiento y la misma cuenta. */
async function device(browser: Browser, drive: DriveServer): Promise<Page> {
  const { viewport, userAgent, hasTouch, isMobile, deviceScaleFactor, locale, baseURL } =
    test.info().project.use;
  const context = await browser.newContext({
    ...(viewport ? { viewport } : {}),
    ...(userAgent ? { userAgent } : {}),
    ...(baseURL ? { baseURL } : {}),
    ...(locale ? { locale } : {}),
    hasTouch: hasTouch ?? false,
    isMobile: isMobile ?? false,
    deviceScaleFactor: deviceScaleFactor ?? 1,
    // Las peticiones que pasaran por él no llegarían al servidor simulado.
    serviceWorkers: 'block',
  });
  contexts.push(context);
  await context.route('https://accounts.google.com/gsi/client', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: IDENTITY }),
  );
  await context.route('https://www.googleapis.com/**', drive.handle);
  await context.route('https://oauth2.googleapis.com/revoke?*', (route) => {
    drive.revoked.push(new URL(route.request().url()).searchParams.get('token') ?? '');
    return route.fulfill({ json: {}, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  const page = await context.newPage();
  page.on('console', (message) => {
    const text = message.text();
    if (['error', 'warning'].includes(message.type()) && !text.startsWith('Service Worker')) {
      problems.push(text);
    }
  });
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto('/');
  await expect(editor(page)).toBeVisible();
  return page;
}

async function connect(page: Page) {
  await command(page, 'ajustes');
  await dialog(page).getByRole('checkbox', { name: 'Activar la sincronización' }).click();
  const id = dialog(page).getByLabel('Identificador de cliente');
  await id.fill(CLIENT_ID);
  await id.press('Enter');
  await dialog(page).getByRole('button', { name: 'Conectar con Google' }).click();
  await expect(dialog(page).getByText('Conectado.')).toBeVisible();
  await expect(dialog(page).getByText(/Última sincronización/)).toBeVisible();
}

async function sync(page: Page) {
  await command(page, 'sincronizar drive');
  await command(page, 'ajustes');
  await expect(dialog(page).getByText(/^(Conectado\.|1 elemento)/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** El estado puede decir todavía «Conectado» justo antes de empezar: lo que cuenta es lo que hay en Drive. */
const uploaded = (drive: DriveServer, text: string) =>
  expect
    .poll(() => [...drive.files.values()].map(({ content }) => content.split('\n').at(-1)))
    .toContain(text);

test.beforeEach(() => {
  contexts = [];
  problems = [];
});

test.afterEach(async () => {
  for (const context of contexts) await context.close();
  expect(problems).toEqual([]);
});

test('sin activarla no se pide nada a Google', async ({ browser }) => {
  const requests: string[] = [];
  const page = await device(browser, new DriveServer());
  page.on('request', (request) => requests.push(request.url()));
  await page.reload();
  await expect(editor(page)).toBeVisible();
  await command(page, 'ajustes');
  await expect(dialog(page).getByRole('checkbox', { name: 'Activar la sincronización' })).not.toBeChecked();
  await page.waitForLoadState('networkidle');
  expect(requests.filter((url) => /google/.test(new URL(url).host))).toEqual([]);
});

test('dos dispositivos quedan iguales y un conflicto se resuelve sin perder nada', async ({ browser }) => {
  const drive = new DriveServer();
  const [one, two] = [await device(browser, drive), await device(browser, drive)];
  await write(one, '# Compartido\n\nprimera');
  await connect(one);
  for (const colorScheme of ['light', 'dark'] as const) {
    await one.emulateMedia({ colorScheme });
    const { violations } = await new AxeBuilder({ page: one }).analyze();
    expect(violations).toEqual([]);
  }
  await one.keyboard.press('Escape');
  const stored = [...drive.files.values()].find(({ content }) => content.includes('primera'));
  expect(stored?.name).toMatch(/^[\w-]+\.md$/);

  await connect(two);
  await two.keyboard.press('Escape');
  await two.keyboard.press('ControlOrMeta+p');
  await two.getByRole('option').filter({ hasText: 'Bienvenida' }).first().click();
  await expect(editor(two)).toContainText('primera');

  await write(two, '# Compartido\n\nsegunda');
  await sync(two);
  await uploaded(drive, 'segunda');
  await sync(one);
  await expect(editor(one)).toContainText('segunda');

  await write(one, '# Compartido\n\nuno');
  await write(two, '# Compartido\n\ndos');
  await sync(one);
  await uploaded(drive, 'uno');
  await sync(two);
  await two.getByRole('alert').getByRole('button', { name: 'Resolver' }).click();
  const conflict = two.getByRole('dialog', { name: 'Conflicto entre dispositivos' });
  await expect(conflict.getByText('+ uno')).toBeVisible();
  const { violations } = await new AxeBuilder({ page: two }).analyze();
  expect(violations).toEqual([]);
  await conflict.getByRole('button', { name: 'Conservar los dos' }).click();
  await expect(two.getByRole('dialog')).toHaveCount(0);
  await sync(two);
  await uploaded(drive, 'dos');
  await uploaded(drive, 'uno');
});

test('las imágenes y los temas propios llegan con el documento', async ({ browser }) => {
  const drive = new DriveServer();
  const [one, two] = [await device(browser, drive), await device(browser, drive)];
  await write(one, 'Mi foto: ');
  await one.keyboard.press('ControlOrMeta+End');
  await pasteImage(editor(one));
  await expect(editor(one)).toContainText('![foto](asset:');
  await command(one, 'personalizar tema');
  await one.getByRole('dialog').getByLabel('Nombre').fill('Propio');
  await one.getByRole('button', { name: 'Guardar como tema nuevo' }).click();
  await expect(one.getByText('Tema «Propio» guardado.')).toBeVisible();
  await one.keyboard.press('Escape');
  await connect(one);
  const names = () => [...drive.files.values()].map(({ name }) => name.replace(/^[\w-]+/, '')).sort();
  await expect.poll(names).toEqual(['', '.md', '.png', '.theme.json']);

  // El texto llega antes que la imagen: el hueco se rellena solo.
  const image = [...drive.files.values()].find(({ name }) => name.endsWith('.png'));
  if (image) image.trashed = true;
  await connect(two);
  await two.keyboard.press('Escape');
  await two.keyboard.press('ControlOrMeta+p');
  await two.getByRole('option').filter({ hasText: 'Bienvenida' }).first().click();
  await two.keyboard.press('ControlOrMeta+2');
  const preview = two.getByRole('region', { name: 'Vista previa' });
  await expect(preview.getByText('Mi foto:')).toBeVisible();
  await expect(preview.getByText(/foto$/)).toBeVisible();
  if (image) image.trashed = false;
  await sync(two);
  const picture = preview.getByAltText('foto');
  await expect(picture).toHaveAttribute('src', /^blob:/);
  await expect.poll(() => picture.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBe(8);
  await command(two, 'personalizar tema');
  await expect(two.getByRole('dialog').getByLabel('Nombre')).toHaveValue('Propio');
});

test('cuando caduca el permiso, un aviso permite volver a conectar', async ({ browser }) => {
  const drive = new DriveServer();
  const page = await device(browser, drive);
  await connect(page);
  await page.keyboard.press('Escape');
  // El permiso se guarda en la pestaña: sin él, es como si hubiera pasado una hora.
  await page.evaluate(() => {
    sessionStorage.clear();
  });
  await page.reload();
  const notice = page.locator('.notice', { hasText: 'su permiso ha caducado' });
  await expect(notice).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).include('.notices').analyze();
  expect(violations).toEqual([]);
  await notice.getByRole('button', { name: 'Volver a conectar' }).click();
  await expect(notice).toHaveCount(0);
  await write(page, 'después de reconectar');
  await sync(page);
  await uploaded(drive, 'después de reconectar');
});

test('al desactivarla se retira el permiso y los documentos siguen', async ({ browser }) => {
  const drive = new DriveServer();
  const page = await device(browser, drive);
  await write(page, 'texto');
  await connect(page);
  await dialog(page).getByRole('button', { name: 'Desconectar' }).click();
  await expect(dialog(page).getByText('Desconectado. Tus documentos siguen aquí y en Drive.')).toBeVisible();
  expect(drive.revoked).toEqual(['prueba']);
  await expect(dialog(page).getByRole('checkbox', { name: 'Activar la sincronización' })).not.toBeChecked();
  await page.keyboard.press('Escape');
  await expect(editor(page)).toHaveText('texto');
  expect([...drive.files.values()].some(({ content }) => content === 'texto')).toBe(true);
});
