import { afterEach, expect, it, vi } from 'vitest';
import { followVisibleArea } from './visibleArea';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('deja la aplicación encima del teclado y la devuelve a su sitio al cerrarlo', () => {
  const viewport = Object.assign(new EventTarget(), { height: 800, offsetTop: 0, scale: 1 });
  vi.stubGlobal('visualViewport', viewport);
  vi.stubGlobal('innerHeight', 800);
  const { style, dataset } = document.documentElement;
  const change = (patch: Partial<typeof viewport>) => {
    Object.assign(viewport, patch);
    viewport.dispatchEvent(new Event('resize'));
  };
  followVisibleArea();
  expect(dataset.typing).toBeUndefined();

  // Safari: el teclado tapa la página.
  change({ height: 450, offsetTop: 40 });
  expect(dataset.typing).toBe('');
  expect(style.getPropertyValue('--visible-height')).toBe('450px');
  expect(style.getPropertyValue('--visible-top')).toBe('40px');

  // Android: la página ya se ha encogido.
  vi.stubGlobal('innerHeight', 450);
  change({ offsetTop: 0 });
  expect(dataset.typing).toBe('');
  expect(style.getPropertyValue('--visible-height')).toBe('');

  vi.stubGlobal('innerHeight', 800);
  change({ height: 740 }); // La barra del navegador no es un teclado.
  expect(dataset.typing).toBeUndefined();
  change({ height: 400, scale: 2 }); // Página ampliada.
  expect(dataset.typing).toBeUndefined();
});
