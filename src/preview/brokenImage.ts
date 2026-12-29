import type { Dictionary } from '../i18n';

/** Sustituye una imagen que no carga, o que el saneado ha dejado sin destino, por un texto. */
export function showBrokenImage(image: Element, t: Dictionary): HTMLElement {
  const alt = image.getAttribute('alt')?.trim();
  const fallback = document.createElement('span');
  fallback.className = 'md-image-broken';
  fallback.textContent = alt ? `${t.imageUnavailable}: ${alt}` : t.imageUnavailable;
  image.replaceWith(fallback);
  return fallback;
}
