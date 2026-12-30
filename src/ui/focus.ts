/**
 * Al cerrar una ventana, WebKit tarda unos fotogramas en permitir el foco en el resto de la página.
 * Hasta entonces `focus()` no hace nada y tampoco avisa.
 */
const ATTEMPTS = 10;

/** Llama a `attempt` en cada fotograma hasta que devuelva `true` o se acaben los intentos. */
export function focusSoon(attempt: () => boolean, left = ATTEMPTS): void {
  requestAnimationFrame(() => {
    if (!attempt() && left > 1) focusSoon(attempt, left - 1);
  });
}

/** Devuelve el foco a `opener` si la ventana que se cierra lo ha dejado en ninguna parte. */
export function restoreFocus(opener: Element | null): void {
  const attempt = () => {
    const lost = document.activeElement === document.body;
    if (lost && opener instanceof HTMLElement && opener.isConnected) opener.focus();
    return document.activeElement !== document.body;
  };
  attempt();
  // Aunque parezca que no se ha perdido: puede seguir dentro de la ventana que se está quitando.
  focusSoon(attempt);
}
