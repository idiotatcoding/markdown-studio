import { useLayoutEffect, useMemo } from 'react';
import { DEFAULT_THEME } from '../documents/model';
import { session } from '../documents/session';
import { useDark } from '../state/useDark';
import type { DocumentTheme } from '../types';
import { customThemes } from './library';
import { resolveTheme, themeAt } from './presets';

/** Tema del documento abierto, con los colores de día o de noche. */
export function useDocumentTheme(): { theme: DocumentTheme; waiting: boolean } {
  const temaId = session.use().doc?.temaId ?? DEFAULT_THEME;
  const custom = customThemes.use();
  const dark = useDark();
  const theme = useMemo(
    () => themeAt(resolveTheme(temaId, custom ?? []), dark),
    [temaId, custom, dark],
  );
  // Un tema propio que aún se está leyendo: se espera para no mostrar otro un instante.
  return { theme, waiting: custom === null && theme.id !== temaId };
}

/** En el panel, para que el fondo del tema llegue a los bordes. */
export function useVariables(pane: () => HTMLElement | null, variables: Record<string, string>) {
  useLayoutEffect(() => {
    const element = pane();
    if (!element) return;
    const names = Object.entries(variables);
    for (const [name, value] of names) element.style.setProperty(name, value);
    return () => {
      for (const [name] of names) element.style.removeProperty(name);
    };
    // Solo importa el momento de cada cambio: el panel es siempre el mismo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variables]);
}
