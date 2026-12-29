const SEEN_KEY = 'markdown-studio:safari-notice';

/**
 * Safari borra lo que guarda una página tras siete días de uso sin interactuar con ella. Una
 * aplicación añadida a la pantalla de inicio cuenta sus propios días. https://webkit.org/?p=10218
 */
export const safariMayDelete = (): boolean =>
  navigator.vendor.startsWith('Apple') &&
  navigator.userAgent.includes('Version/') &&
  !matchMedia('(display-mode: standalone)').matches;

export function safariNoticePending(): boolean {
  try {
    return safariMayDelete() && localStorage.getItem(SEEN_KEY) === null;
  } catch {
    return false; // Sin almacenamiento no se podría dejar de mostrar.
  }
}

export function dismissSafariNotice(): void {
  try {
    localStorage.setItem(SEEN_KEY, 'true');
  } catch {
    // Volverá a aparecer.
  }
}
