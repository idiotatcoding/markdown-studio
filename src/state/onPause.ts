/**
 * Agrupa avisos seguidos en una sola llamada. Con textos cortos es casi inmediata; con textos largos
 * espera a una pausa al escribir, como mucho `MAX_WAIT`, para no competir con las teclas.
 */
const PAUSE = 200;
const MAX_WAIT = 1000;
/** Por debajo de este tamaño, renderizar y contar cabe de sobra entre dos teclas. */
const LONG_TEXT = 20_000;

export function onPause(work: () => void, length: () => number): { run: () => void; stop: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let since: number | null = null;
  return {
    run: () => {
      const now = Date.now();
      since ??= now;
      clearTimeout(timer);
      const wait = length() < LONG_TEXT ? 0 : Math.max(0, Math.min(PAUSE, since + MAX_WAIT - now));
      timer = setTimeout(() => {
        since = null;
        work();
      }, wait);
    },
    stop: () => {
      clearTimeout(timer);
      since = null;
    },
  };
}
