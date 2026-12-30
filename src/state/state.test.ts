import { describe, expect, it, vi } from 'vitest';
import { en } from '../i18n/en';
import { es } from '../i18n/es';
import { classroomDictionaries } from '../i18n/classroom';
import { navigationDictionaries } from '../i18n/navigation';
import { reviewDictionaries } from '../i18n/review';
import { shareDictionaries } from '../i18n/share';
import { studioDictionaries } from '../i18n/studio';
import { syncDictionaries } from '../i18n/sync';
import { vaultDictionaries } from '../i18n/vault';
import { shortcut } from '../ui/keys';
import {
  draftLength,
  getDraftText,
  isDraftDirty,
  loadDraft,
  markDraftSaved,
  setDraftSource,
  setDraftText,
} from './draft';
import { getPreferences, parsePreferences, PREFERENCES_KEY, setPreferences } from './preferences';
import { computeStats } from './stats';

describe('preferencias', () => {
  it('usa el idioma del navegador y el tema del sistema por defecto', () => {
    expect(parsePreferences(null, 'es-MX')).toEqual({
      theme: 'system',
      locale: 'es',
      viewMode: 'split',
      sidebarOpen: true,
      panelOpen: false,
      panelTab: 'outline',
      focusMode: false,
      typewriterMode: false,
      formatted: false,
      textSize: 100,
      split: 51,
      spellcheck: true,
      order: 'modified',
      folderTree: true,
      closedFolders: [],
    });
    expect(parsePreferences(null, 'fr-FR').locale).toBe('en');
  });

  it('descarta solo los campos dañados', () => {
    const raw = JSON.stringify({ theme: 'dark', locale: 'xx', sidebarOpen: 'no' });
    expect(parsePreferences(raw, 'es')).toMatchObject({
      theme: 'dark',
      locale: 'es',
      sidebarOpen: true,
    });
    for (const broken of ['{', 'null', '[]', '3']) {
      expect(parsePreferences(broken, 'es').theme).toBe('system');
    }
  });

  it('guarda los cambios', () => {
    setPreferences({ theme: 'dark' });
    expect(getPreferences().theme).toBe('dark');
    expect(parsePreferences(localStorage.getItem(PREFERENCES_KEY), 'es').theme).toBe('dark');
  });
});

describe('preferencias en dos pestañas', () => {
  it('un cambio no deshace lo que ha guardado otra', () => {
    setPreferences({ viewMode: 'split' });
    const other = { ...getPreferences(), viewMode: 'preview' };
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(other));
    setPreferences({ focusMode: true });
    expect(getPreferences()).toMatchObject({ viewMode: 'split', focusMode: true });
    expect(parsePreferences(localStorage.getItem(PREFERENCES_KEY), 'es')).toMatchObject({
      viewMode: 'preview',
      focusMode: true,
    });
  });
});

describe('borrador', () => {
  it('distingue lo escrito de lo que viene del dispositivo', () => {
    loadDraft('hola');
    expect(isDraftDirty()).toBe(false);
    setDraftText('hola a todos');
    expect(isDraftDirty()).toBe(true);
    markDraftSaved('hola a');
    expect(isDraftDirty()).toBe(true);
    markDraftSaved('hola a todos');
    expect(isDraftDirty()).toBe(false);
    expect(getDraftText()).toBe('hola a todos');
  });

  it('compone el texto del editor solo cuando alguien lo pide', () => {
    const read = vi.fn(() => 'del editor');
    setDraftSource(read, 10);
    expect(isDraftDirty()).toBe(true);
    expect(draftLength()).toBe(10);
    expect(read).not.toHaveBeenCalled();
    expect(getDraftText()).toBe('del editor');
    expect(getDraftText()).toBe('del editor');
    expect(read).toHaveBeenCalledTimes(1);
    setDraftSource(read, 10);
    loadDraft('otro documento');
    expect(getDraftText()).toBe('otro documento');
  });
});

describe('estadísticas', () => {
  it.each([
    ['', 0, 0, 0],
    ['Hola, mundo', 2, 11, 1],
    ["don't bien-estar", 2, 16, 1],
    ['# Título\n\n- uno', 2, 15, 1],
    ['\u{20000}a', 1, 2, 1],
  ])('cuenta %j', (text, words, characters, readingMinutes) => {
    expect(computeStats(text)).toEqual({ words, characters, readingMinutes });
  });

  it('redondea la lectura hacia arriba en documentos largos', () => {
    expect(computeStats('palabra '.repeat(20_000))).toEqual({
      words: 20_000,
      characters: 160_000,
      readingMinutes: 100,
    });
  });
});

describe('diccionarios', () => {
  it.each([
    ['inicial', { es, en }],
    ['bóveda', vaultDictionaries],
    ['estudio', studioDictionaries],
    ['sincronización', syncDictionaries],
    ['navegación', navigationDictionaries],
    ['compartir', shareDictionaries],
    ['clase', classroomDictionaries],
    ['repaso', reviewDictionaries],
  ])('%s: tienen las mismas claves y ningún texto vacío', (_name, all) => {
    expect(Object.keys(all.en).sort()).toEqual(Object.keys(all.es).sort());
    for (const [name, value] of [all.es, all.en].flatMap((texts) => Object.entries<unknown>(texts))) {
      // Los atajos reciben cómo se escriben en este sistema.
      const input = /^a11y/.test(name) ? shortcut : name === 'removedElsewhere' ? ['a'] : 'a';
      expect(typeof value === 'function' ? (value as (...args: unknown[]) => string)(input, 1) : value).not.toBe('');
    }
  });
});
