import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';
import { setDraftText } from '../state/draft';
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

// jsdom no calcula el diseño ni tiene workers: Playwright cubre los reales.
globalThis.ResizeObserver = class {
  observe = () => undefined;
  unobserve = () => undefined;
  disconnect = () => undefined;
};
Element.prototype.scrollIntoView = () => undefined;
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
globalThis.Worker = TestWorker as unknown as typeof Worker;

beforeEach(() => {
  setMedia({ wide: true, dark: false });
  setPreferences(parsePreferences(null, 'es-ES'));
});

afterEach(() => {
  cleanup();
  setDraftText('');
  localStorage.clear();
});
