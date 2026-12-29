import { act } from '@testing-library/react';
import { PREFERS_DARK, WIDE_LAYOUT } from '../state/useMediaQuery';

const active = new Map<string, boolean>();
const listeners = new Set<() => void>();

/** jsdom no implementa matchMedia: simula el ancho y el tema del sistema. */
export function setMedia({ wide, dark }: { wide: boolean; dark: boolean }): void {
  active.set(WIDE_LAYOUT, wide).set(PREFERS_DARK, dark);
  act(() => {
    listeners.forEach((listener) => {
      listener();
    });
  });
}

window.matchMedia = (query) =>
  ({
    matches: active.get(query) ?? false,
    // CodeMirror también escucha media queries (impresión): solo se simulan las de la app.
    addEventListener: (_: string, listener: () => void) =>
      active.has(query) && listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }) as unknown as MediaQueryList;
