/**
 * Marca si lo último que se usó fue el teclado. Safari no aplica `:focus-visible` al elegir una opción
 * con las flechas, y no se vería dónde está el foco.
 */
export function trackKeyboard(): void {
  const { dataset } = document.documentElement;
  addEventListener('keydown', () => (dataset.keyboard = ''), { capture: true });
  addEventListener('pointerdown', () => delete dataset.keyboard, { capture: true });
}
