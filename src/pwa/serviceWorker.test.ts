import { afterEach, beforeEach, expect, it, vi } from 'vitest';

class FakeWorker extends EventTarget {
  state = 'installing';
  postMessage = vi.fn();
  install() {
    this.state = 'installed';
    this.dispatchEvent(new Event('statechange'));
  }
}

class FakeRegistration extends EventTarget {
  waiting: FakeWorker | null = null;
  installing: FakeWorker | null = null;
  update = vi.fn(() => Promise.resolve());
}

const reload = vi.fn();
const flush = vi.fn(() => Promise.resolve(true));

/** Cada prueba es una página nueva. */
async function openPage(controlled: boolean) {
  const registration = new FakeRegistration();
  const container = Object.assign(new EventTarget(), {
    controller: controlled ? {} : null,
    ready: Promise.resolve(registration),
    register: () => Promise.resolve(registration),
  });
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator) as object, { serviceWorker: container }));
  vi.stubGlobal('location', { reload });
  vi.resetModules();
  vi.doMock('../documents/session', () => ({ flush }));
  // Tiene sus propias pruebas.
  vi.doMock('./extras', () => ({ watchExtras: vi.fn(), stopExtras: () => Promise.resolve() }));
  const module = await import('./serviceWorker');
  module.startServiceWorker();
  await Promise.resolve();
  await Promise.resolve();
  const download = () => {
    const worker = new FakeWorker();
    registration.installing = worker;
    registration.dispatchEvent(new Event('updatefound'));
    registration.waiting = worker;
    worker.install();
    return worker;
  };
  const takeControl = async () => {
    container.controller = {};
    container.dispatchEvent(new Event('controllerchange'));
    await new Promise((resolve) => setTimeout(resolve));
  };
  return { ...module, registration, download, takeControl };
}

beforeEach(() => {
  vi.stubEnv('PROD', true);
  reload.mockClear();
  flush.mockReset().mockResolvedValue(true);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.doUnmock('../documents/session');
  vi.doUnmock('./extras');
});

it('la primera instalación ni avisa ni recarga', async () => {
  const page = await openPage(false);
  page.download();
  await page.takeControl();
  expect(page.updateReady.get()).toBe(false);
  expect(reload).not.toHaveBeenCalled();
});

it('guarda antes de activar la versión nueva y recarga al tomar el control', async () => {
  const page = await openPage(true);
  const worker = page.download();
  expect(page.updateReady.get()).toBe(true);
  expect(worker.postMessage).not.toHaveBeenCalled();
  expect(await page.applyUpdate()).toBe(true);
  expect(flush).toHaveBeenCalled();
  expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
  expect(reload).not.toHaveBeenCalled();
  await page.takeControl();
  expect(reload).toHaveBeenCalledTimes(1);
});

it('si el texto no se puede guardar, no actualiza', async () => {
  const page = await openPage(true);
  const worker = page.download();
  flush.mockResolvedValue(false);
  expect(await page.applyUpdate()).toBe(false);
  expect(worker.postMessage).not.toHaveBeenCalled();
  expect(reload).not.toHaveBeenCalled();
});

it('si se acepta en otra pestaña, una ventana a la vista pregunta y una oculta recarga', async () => {
  const visible = await openPage(true);
  await visible.takeControl();
  expect(visible.updateReady.get()).toBe(true);
  expect(reload).not.toHaveBeenCalled();
  await visible.applyUpdate(); // Ya no queda nada en espera: basta con recargar.
  expect(reload).toHaveBeenCalledTimes(1);

  reload.mockClear();
  const hidden = await openPage(true);
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  await hidden.takeControl();
  expect(reload).toHaveBeenCalledTimes(1);

  reload.mockClear();
  flush.mockResolvedValue(false);
  await hidden.takeControl();
  expect(reload).not.toHaveBeenCalled();
  expect(hidden.updateReady.get()).toBe(true);
});
