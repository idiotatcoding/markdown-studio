import { useCallback, useSyncExternalStore } from 'react';

export const WIDE_LAYOUT = '(min-width: 1024px)';
export const PREFERS_DARK = '(prefers-color-scheme: dark)';

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (listener: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener('change', listener);
      return () => {
        media.removeEventListener('change', listener);
      };
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
}
