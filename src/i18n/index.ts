import { usePreferences } from '../state/preferences';
import type { Locale } from '../types';
import { en } from './en';
import { es } from './es';

export type Dictionary = typeof es;

export const dictionaries: Record<Locale, Dictionary> = { es, en };

export function useI18n(): Dictionary {
  return dictionaries[usePreferences().locale];
}
