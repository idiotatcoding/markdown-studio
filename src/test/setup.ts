import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';
import { loadLocale } from '../i18n';
import { loadDraft } from '../state/draft';
import { parsePreferences, setPreferences } from '../state/preferences';
import { setMedia } from './media';
import { TestWorker } from './worker';

// jsdom no implementa los diálogos modales; el foco real lo cubre Playwright.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
};

// Tampoco los `popover`, pero su hoja de estilos sí los oculta.
HTMLElement.prototype.showPopover = function () {
  this.style.display = 'block';
};
HTMLElement.prototype.hidePopover = function () {
  this.dispatchEvent(Object.assign(new Event('toggle'), { newState: 'closed' }));
};

// jsdom no calcula el diseño ni tiene workers: Playwright cubre los reales.
globalThis.ResizeObserver = class {
  observe = () => undefined;
  unobserve = () => undefined;
  disconnect = () => undefined;
};
Element.prototype.scrollIntoView = () => undefined;
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
globalThis.Worker = TestWorker as unknown as typeof Worker;

// Lo que se descarga al usarse se compila la primera vez: con la máquina ocupada tarda más de un segundo.
configure({ asyncUtilTimeout: 5000 });

await loadLocale('en');

beforeEach(() => {
  setMedia({ wide: true, dark: false });
  setPreferences(parsePreferences(null, 'es-ES'));
});

afterEach(() => {
  cleanup();
  loadDraft('');
  localStorage.clear();
});
