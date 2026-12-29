/** Lo que ocupa como poco un teclado en pantalla. Las barras del navegador miden menos. */
const KEYBOARD = 150;

/**
 * Mantiene la aplicación en la parte de la pantalla que deja libre el teclado. El navegador no
 * encoge la página: la tapa y la desplaza. `interactive-widget` lo evitaría solo en Android, y en
 * Safari escribe un aviso en la consola.
 */
export function followVisibleArea(): void {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const { style, dataset } = document.documentElement;
  let width = 0;
  let tallest = 0;
  const update = () => {
    // Con la página ampliada, lo visible es más pequeño, pero no por el teclado.
    if (viewport.scale > 1.01) return;
    if (innerWidth !== width) {
      width = innerWidth;
      tallest = 0; // Se ha girado la pantalla.
    }
    tallest = Math.max(tallest, innerHeight, viewport.height);
    const open = tallest - viewport.height > KEYBOARD;
    if (open) dataset.typing = '';
    else delete dataset.typing;
    if (open && innerHeight - viewport.height > 1) {
      style.setProperty('--visible-height', `${viewport.height}px`);
      style.setProperty('--visible-top', `${viewport.offsetTop}px`);
    } else {
      style.removeProperty('--visible-height');
      style.removeProperty('--visible-top');
    }
  };
  viewport.addEventListener('resize', update);
  viewport.addEventListener('scroll', update);
  update();
}
