import { useEffect, useState } from 'react';
import { draftLength, getDraftText, subscribeDraft } from './draft';
import { onPause } from './onPause';

/**
 * Algo que se obtiene del borrador. Se calcula después de cada tecla, no durante: en un documento
 * largo tarda varios milisegundos. `derive` debe ser siempre la misma función.
 */
export function useDraft<T>(derive: (text: string) => T): T {
  const [value, setValue] = useState(() => derive(getDraftText()));
  useEffect(() => {
    const update = () => {
      setValue(derive(getDraftText()));
    };
    const { run, stop } = onPause(update, draftLength);
    update(); // Puede haber cambiado entre el renderizado y este momento.
    const unsubscribe = subscribeDraft(run);
    return () => {
      stop();
      unsubscribe();
    };
  }, [derive]);
  return value;
}
