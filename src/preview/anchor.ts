import { ID_PREFIX } from '../renderer/sanitize';

/**
 * Los bloques lejanos tienen una altura estimada (`content-visibility`): la real se conoce al
 * llegar, y el destino se mueve. Se vuelve a alinear en los fotogramas siguientes.
 */
const ALIGN_FRAMES = 5;
/** Al abrir la vista previa, un documento largo tarda en estar entero. */
const MAX_WAIT = 5000;

/** Destino de un enlace interno, sin la almohadilla. */
export function hashOf(link: Element): string {
  const hash = (link.getAttribute('href') ?? '').slice(1);
  try {
    return decodeURIComponent(hash);
  } catch {
    return hash; // Un `%` suelto en el HTML de la persona: se usa tal cual.
  }
}

/** Lleva a un encabezado o a una nota sin cambiar la URL de la aplicación. */
export function goToAnchor(root: Element, id: string): void {
  const selector = `#${CSS.escape(ID_PREFIX + id)}`;
  const deadline = performance.now() + MAX_WAIT;
  let left = ALIGN_FRAMES;
  const align = () => {
    const target = root.querySelector<HTMLElement>(selector);
    if (!target) {
      if (performance.now() < deadline) requestAnimationFrame(align);
      return;
    }
    target.scrollIntoView({ block: 'start' });
    if (left === ALIGN_FRAMES) {
      if (!target.matches('a, input, button')) target.tabIndex = -1;
      target.focus({ preventScroll: true });
    }
    if (--left > 0) requestAnimationFrame(align);
  };
  align();
}
