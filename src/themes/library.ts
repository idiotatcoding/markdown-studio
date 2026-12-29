import { createStore } from '../state/store';
import { openDatabase } from '../storage/database';
import type { DocumentTheme, ThemePresetId } from '../types';

/** Va en la carga inicial, con el selector de la cabecera. El resto de cada tema se descarga aparte. */
export const PRESET_NAMES: Record<ThemePresetId, string> = {
  minimal: 'Minimal',
  github: 'GitHub',
  academic: 'Academic',
  notion: 'Notion',
  things: 'Things',
  typewriter: 'Typewriter',
  flexoki: 'Flexoki',
  nord: 'Nord',
  dark: 'Dark',
};

/** Temas propios por orden alfabético, o null mientras se leen. */
export const customThemes = createStore<readonly DocumentTheme[] | null>(null);

const channel =
  typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('markdown-studio:themes');

export async function loadThemes(): Promise<void> {
  try {
    const themes = await (await openDatabase()).getAll('themes');
    customThemes.set(themes.sort((a, b) => a.nombre.localeCompare(b.nombre)));
  } catch {
    customThemes.set(customThemes.get() ?? []); // Quedan los de serie.
  }
}

/** Tras escribir temas: actualiza esta pestaña y avisa a las demás. */
export function announceThemes(): Promise<void> {
  channel?.postMessage(null);
  return loadThemes();
}

channel?.addEventListener('message', () => void loadThemes());

/** Nombre del tema de un documento. Uno eliminado se muestra como el de por defecto. */
export function useThemeName(id: string): string {
  const custom = customThemes.use();
  if (Object.hasOwn(PRESET_NAMES, id)) return PRESET_NAMES[id as ThemePresetId];
  return custom?.find((theme) => theme.id === id)?.nombre ?? (custom ? PRESET_NAMES.things : '');
}
