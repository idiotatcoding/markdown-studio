import { type RefObject, useLayoutEffect } from 'react';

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
      // WebKit no siempre lo devuelve: el resto de la página acaba de dejar de estar inerte.
      const lost = document.activeElement === document.body;
      if (lost && opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [dialog, focused]);
}
