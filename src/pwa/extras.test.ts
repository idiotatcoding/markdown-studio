import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const SIZES = {
  '/assets/lang-python-aaaaaaaa.js': 100,
  '/assets/mermaid-bbbbbbbb.js': 1000,
  '/assets/anton-latin-cccccccc.woff2': 10,
};
const [PYTHON, MERMAID, ANTON] = Object.keys(SIZES) as [string, string, string];

/** Lo que hay guardado, como rutas. */
let saved: Set<string>;
let fails: string | null;
let touch: boolean;

interface Setup {
  connection?: { type?: string; saveData?: boolean };
  preferences?: object;
  loaded?: string[];
}

/** Cada prueba es una página nueva. */
async function openPage({ connection, preferences = {}, loaded = [] }: Setup = {}) {
  localStorage.clear();
  localStorage.setItem('markdown-studio:preferences', JSON.stringify(preferences));
  const target = connection && Object.assign(new EventTarget(), connection);
  Object.defineProperty(navigator, 'connection', { value: target, configurable: true });
  vi.spyOn(performance, 'getEntriesByType').mockReturnValue(
    loaded.map((url) => ({ name: `${location.origin}${url}` }) as PerformanceEntry),
  );
  vi.resetModules();
  return { ...(await import('./extras')), connection: target };
}

beforeEach(() => {
  saved = new Set();
  fails = null;
  touch = true;
  vi.stubGlobal('matchMedia', () => ({ matches: touch }));
  vi.stubGlobal('fetch', () => Promise.resolve(new Response(JSON.stringify(SIZES))));
  // La de Node no admite rutas ni la señal de jsdom.
  vi.stubGlobal(
    'Request',
    class {
      constructor(readonly url: string) {}
    },
  );
  vi.stubGlobal('caches', {
    open: () =>
      Promise.resolve({
        keys: () => Promise.resolve([...saved].map((url) => ({ url: location.origin + url }))),
        add: ({ url }: Request) => {
          if (url === fails) return Promise.reject(new TypeError('Failed to fetch'));
          saved.add(url);
          return Promise.resolve();
        },
        delete: (url: string) => Promise.resolve(saved.delete(url)),
      }),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'connection');
});

it('en un ordenador lo guarda todo, salvo con el ahorro de datos', async () => {
  touch = false;
  const saving = await openPage({ connection: { saveData: true } });
  await saving.updateExtras();
  expect(saved.size).toBe(0);
  const page = await openPage();
  await page.updateExtras();
  expect(saved).toEqual(new Set([PYTHON, MERMAID, ANTON]));
  expect(page.extras.get()).toEqual({ missing: 0, total: 1110, downloading: false });
});

it('en un móvil guarda solo lo que ya ha usado la página', async () => {
  const page = await openPage({ loaded: ['/assets/index-dddddddd.js', ANTON] });
  await page.updateExtras();
  expect(saved).toEqual(new Set([ANTON]));
  expect(page.extras.get()).toEqual({ missing: 1100, total: 1110, downloading: false });
});

it('en un móvil lo descarga todo al pasar a una wifi', async () => {
  const page = await openPage({ connection: { type: 'cellular' } });
  page.watchExtras();
  await page.updateExtras();
  expect(saved.size).toBe(0);
  if (page.connection) page.connection.type = 'wifi';
  page.connection?.dispatchEvent(new Event('change'));
  await page.updateExtras();
  expect(saved.size).toBe(3);
});

it('si la persona lo pide, lo descarga todo y lo recuerda', async () => {
  const page = await openPage({ connection: { type: 'cellular' } });
  await page.downloadEverything();
  expect(saved.size).toBe(3);
  expect(localStorage.getItem('markdown-studio:preferences')).toContain('"offlineAll":true');
});

it('al cambiar de versión sustituye lo que se usaba y quita lo antiguo', async () => {
  saved = new Set(['/assets/lang-python-zzzz-_zz.js', '/assets/retirado-zzzzzzzz.js']);
  await (await openPage()).updateExtras();
  expect(saved).toEqual(new Set([PYTHON]));
});

it('se para antes de activar una versión nueva, y puede seguir después', async () => {
  touch = false;
  const page = await openPage();
  const running = page.updateExtras();
  await page.stopExtras();
  await running;
  expect(saved.size).toBe(0);
  expect(page.extras.get()?.downloading).toBe(false);
  await page.updateExtras();
  expect(saved.size).toBe(3);
});

it('si se corta la descarga conserva lo antiguo para volver a intentarlo', async () => {
  const old = '/assets/mermaid-zzzzzzzz.js';
  saved = new Set([old]);
  fails = MERMAID;
  const page = await openPage();
  await page.updateExtras();
  expect(saved).toEqual(new Set([old]));
  expect(page.extras.get()?.downloading).toBe(false);
  fails = null;
  await page.updateExtras();
  expect(saved).toEqual(new Set([MERMAID]));
});
