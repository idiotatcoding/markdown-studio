import type { Extension } from '@codemirror/state';
import { useEffect, useState } from 'react';
import { dictionaries } from '../../i18n';
import { notify } from '../../state/notice';
import { getPreferences } from '../../state/preferences';

let ready: Extension | null = null;

/** Se descarga la primera vez que se activa. Al arrancar con él activado, antes de pintar. */
export async function loadFormatted(): Promise<void> {
  ready ??= (await import('./formatted')).formatted;
}

/** La extensión que muestra el formato, o null mientras se descarga o si no está activada. */
export function useFormatted(enabled: boolean): Extension | null {
  const [, setLoaded] = useState(ready !== null);
  useEffect(() => {
    if (!enabled || ready) return;
    loadFormatted().then(
      () => {
        setLoaded(true);
      },
      () => {
        notify(dictionaries[getPreferences().locale].loadFailed);
      },
    );
  }, [enabled]);
  return enabled ? ready : null;
}
