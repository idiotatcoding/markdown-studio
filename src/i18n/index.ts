import { notify } from '../state/notice';
import { getPreferences, setPreferences, usePreferences } from '../state/preferences';
import type { Locale } from '../types';
import { es } from './es';

export type Dictionary = typeof es;

/** El inglés solo se descarga si se usa. Hasta entonces, sus textos son los españoles. */
export const dictionaries: Record<Locale, Dictionary> = { es, en: es };

export async function loadLocale(locale: Locale): Promise<void> {
  if (locale === 'en') dictionaries.en = (await import('./en')).en;
}

/** Cambia el idioma cuando sus textos ya están descargados. */
export async function setLocale(locale: Locale): Promise<void> {
  try {
    await loadLocale(locale);
    setPreferences({ locale });
  } catch {
    notify(dictionaries[getPreferences().locale].loadFailed);
  }
}

export function useI18n(): Dictionary {
  return dictionaries[usePreferences().locale];
}
