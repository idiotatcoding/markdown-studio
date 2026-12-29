import { DEFAULT_THEME } from '../documents/model';
import { createStore } from '../state/store';
import { openDatabase } from '../storage/database';
import type { DocumentTheme, ThemePresetId } from '../types';

/** Va en la carga inicial, con el selector de la cabecera. El resto de cada tema se descarga aparte. */
export const PRESET_NAMES: Record<ThemePresetId, string> = {
  suizo: 'Cuaderno suizo',
  grotesco: 'Grotesco',
  minimo: 'Mínimo',
  imprenta: 'Imprenta',
  alternativo: 'Alternativo',
};

/** Temas de serie retirados y el que más se parece a cada uno. Los documentos conservan su `temaId`. */
const SUCCESSORS: Record<string, ThemePresetId> = {
  // Era el de por defecto, así que lo tienen casi todos los documentos.
  things: 'suizo',
  github: 'suizo',
  notion: 'suizo',
  latte: 'suizo',
  dark: 'suizo',
  nord: 'suizo',
  mocha: 'suizo',
  minimal: 'minimo',
  dracula: 'grotesco',
  gruvbox: 'grotesco',
  contrast: 'grotesco',
  academic: 'imprenta',
  flexoki: 'imprenta',
  solarized: 'imprenta',
  sepia: 'imprenta',
  editorial: 'imprenta',
  typewriter: 'alternativo',
  'tokyo-night': 'grotesco',
};

/** Ningún tema propio puede usar estos `id`, tampoco los retirados. */
export const isReservedId = (id: string): boolean =>
  Object.hasOwn(PRESET_NAMES, id) || Object.hasOwn(SUCCESSORS, id);

/** `id` del tema con el que se muestra un documento. */
export function currentThemeId(id: string, custom: readonly DocumentTheme[]): string {
  if (Object.hasOwn(PRESET_NAMES, id)) return id;
  if (Object.hasOwn(SUCCESSORS, id)) return SUCCESSORS[id] ?? DEFAULT_THEME;
  return custom.some((theme) => theme.id === id) ? id : DEFAULT_THEME;
}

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

/** `id` y nombre del tema de un documento, o null mientras se leen los propios. */
export function useCurrentTheme(id: string): { id: string; nombre: string } | null {
  const custom = customThemes.use();
  const current = currentThemeId(id, custom ?? []);
  if (!custom && current !== id && !isReservedId(id)) return null;
  const nombre =
    custom?.find((theme) => theme.id === current)?.nombre ?? PRESET_NAMES[current as ThemePresetId];
  return { id: current, nombre };
}
