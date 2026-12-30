let cleanUp: (() => void) | null = null;

interface PrintOptions {
  title: string;
  css: string;
  signal: AbortSignal;
  /** Con el diseño y las fuentes ya listos. */
  onReady?: (root: HTMLElement) => void;
}

/**
 * Abre la impresión del navegador solo con el documento. Se imprime desde la propia página porque
 * en algunos móviles un marco imprimiría la aplicación entera.
 */
export async function printContent(
  pages: readonly HTMLElement[],
  { title, css, signal, onReady }: PrintOptions,
): Promise<void> {
  cleanUp?.();
  const root = document.createElement('div');
  root.className = 'print-root';
  const style = document.createElement('style');
  style.textContent = css;
  root.append(style, ...pages);

  const previousTitle = document.title;
  const events = ['pointerdown', 'keydown'] as const;
  const finish = () => {
    cleanUp = null;
    root.remove();
    // Puede haber cambiado de documento mientras tanto.
    if (document.title === title) document.title = previousTitle;
    events.forEach((event) => {
      window.removeEventListener(event, finish, true);
    });
  };
  cleanUp = finish;
  document.body.append(root);
  try {
    // Calcula el diseño, y con él se piden las fuentes que hacen falta.
    root.getBoundingClientRect();
    await document.fonts.ready;
    signal.throwIfAborted();
    onReady?.(root);
  } catch (error) {
    finish();
    throw error;
  }
  // El navegador propone el título como nombre del PDF.
  document.title = title;
  window.print();
  // En móvil `print` vuelve enseguida y el documento se dibuja después: se retira cuando la
  // persona vuelve a usar la página.
  events.forEach((event) => {
    window.addEventListener(event, finish, true);
  });
}
