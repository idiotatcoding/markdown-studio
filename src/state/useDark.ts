import { usePreferences } from './preferences';
import { PREFERS_DARK, useMediaQuery } from './useMediaQuery';

/** ¿Está la aplicación en oscuro? Según la preferencia o, si no hay, el sistema. */
export function useDark(): boolean {
  const { theme } = usePreferences();
  const systemDark = useMediaQuery(PREFERS_DARK);
  return theme === 'dark' || (theme === 'system' && systemDark);
}
