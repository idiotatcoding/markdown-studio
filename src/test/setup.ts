import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';
import { setDraftText } from '../state/draft';
import { parsePreferences, setPreferences } from '../state/preferences';
import { setMedia } from './media';

// jsdom no implementa los diálogos modales; el foco real lo cubre Playwright.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
};

beforeEach(() => {
  setMedia({ wide: true, dark: false });
  setPreferences(parsePreferences(null, 'es-ES'));
});

afterEach(() => {
  cleanup();
  setDraftText('');
  localStorage.clear();
});
