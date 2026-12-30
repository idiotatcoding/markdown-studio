import { useSyncExternalStore } from 'react';
import type { AppTheme, ListOrder, Locale, PanelTab, Preferences, ViewMode } from '../types';

export const PREFERENCES_KEY = 'markdown-studio:preferences';

const THEMES: readonly AppTheme[] = ['light', 'dark', 'system'];
const LOCALES: readonly Locale[] = ['es', 'en'];
const VIEW_MODES: readonly ViewMode[] = ['editor', 'preview', 'split'];
export const TEXT_SIZES: readonly number[] = [80, 90, 100, 110, 125, 150, 175, 200];
export const DEFAULT_SPLIT = 51;
export const SPLIT_LIMITS = [20, 80] as const;
const TABS: readonly PanelTab[] = ['outline', 'cheatSheet'];
const ORDERS: readonly ListOrder[] = ['modified', 'created', 'name'];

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
    panelTab: oneOf(TABS, stored.panelTab, 'outline'),
    focusMode: oneOf([true, false], stored.focusMode, false),
    typewriterMode: oneOf([true, false], stored.typewriterMode, false),
    spellcheck: oneOf([true, false], stored.spellcheck, true),
    formatted: oneOf([true, false], stored.formatted, false),
    textSize: oneOf(TEXT_SIZES, stored.textSize, 100),
    split:
      typeof stored.split === 'number' && stored.split >= SPLIT_LIMITS[0] && stored.split <= SPLIT_LIMITS[1]
        ? stored.split
        : DEFAULT_SPLIT,
    order: oneOf(ORDERS, stored.order, 'modified'),
    folderTree: oneOf([true, false], stored.folderTree, true),
    closedFolders: Array.isArray(stored.closedFolders)
      ? stored.closedFolders.filter((path) => typeof path === 'string')
      : [],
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

function apply(patch: Partial<Preferences>): void {
  current = { ...current, ...patch };
  listeners.forEach((listener) => {
    listener();
  });
}

/** Solo se guarda lo que cambia: otra pestaña puede haber guardado lo demás después. */
export function setPreferences(patch: Partial<Preferences>): void {
  const stored = readStorage();
  const saved = stored === null ? current : parsePreferences(stored, navigator.language);
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ ...saved, ...patch }));
  } catch {
    // Sin almacenamiento, la preferencia dura lo que dure la pestaña.
  }
  apply(patch);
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
