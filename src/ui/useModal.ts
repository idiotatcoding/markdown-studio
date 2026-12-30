import { type RefObject, useLayoutEffect } from 'react';
import { restoreFocus } from './focus';

/** Una ventana a pantalla completa: atrapa el foco y, al cerrarse, lo devuelve a donde estaba. */
export function useModal(
  dialog: RefObject<HTMLDialogElement | null>,
  focused: RefObject<HTMLElement | null>,
): void {
  // Layout effect: al desmontar, close() debe correr con la ventana aún en la página.
  useLayoutEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement;
    element?.showModal();
    focused.current?.focus();
    return () => {
      element?.close();
      restoreFocus(opener);
    };
  }, [dialog, focused]);
}
