import { useSyncExternalStore } from 'react';
import type { AppTheme, Locale, Preferences, ViewMode } from '../types';

export const PREFERENCES_KEY = 'markdown-studio:preferences';

const THEMES: readonly AppTheme[] = ['light', 'dark', 'system'];
const LOCALES: readonly Locale[] = ['es', 'en'];
const VIEW_MODES: readonly ViewMode[] = ['editor', 'preview', 'split'];

function oneOf<T>(allowed: readonly T[], value: unknown, fallback: T): T {
  return allowed.find((item) => item === value) ?? fallback;
}

/** Valida campo a campo: un valor dañado solo pierde ese campo. */
export function parsePreferences(raw: string | null, language: string): Preferences {
  let stored: Partial<Record<keyof Preferences, unknown>> = {};
  try {
    const parsed: unknown = JSON.parse(raw ?? '{}');
    if (typeof parsed === 'object' && parsed !== null) stored = parsed;
  } catch {
    // JSON dañado: se usan los valores por defecto.
  }
  return {
    theme: oneOf(THEMES, stored.theme, 'system'),
    locale: oneOf(LOCALES, stored.locale, /^es\b/i.test(language) ? 'es' : 'en'),
    viewMode: oneOf(VIEW_MODES, stored.viewMode, 'split'),
    sidebarOpen: oneOf([true, false], stored.sidebarOpen, true),
    panelOpen: oneOf([true, false], stored.panelOpen, false),
    focusMode: oneOf([true, false], stored.focusMode, false),
    typewriterMode: oneOf([true, false], stored.typewriterMode, false),
  };
}

function readStorage(): string | null {
  try {
    return localStorage.getItem(PREFERENCES_KEY);
  } catch {
    return null; // Almacenamiento bloqueado por el navegador.
  }
}

let current = parsePreferences(readStorage(), navigator.language);
const listeners = new Set<() => void>();

export function setPreferences(patch: Partial<Preferences>): void {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(current));
  } catch {
    // Sin almacenamiento, la preferencia dura lo que dure la pestaña.
  }
  listeners.forEach((listener) => {
    listener();
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getPreferences(): Preferences {
  return current;
}

export function usePreferences(): Preferences {
  return useSyncExternalStore(subscribe, getPreferences);
}
