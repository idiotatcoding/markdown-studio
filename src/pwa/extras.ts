import { logFailure } from '../state/log';
import { getPreferences, setPreferences } from '../state/preferences';
import { createStore } from '../state/store';

/** La misma en `pwa.config.ts`: el service worker responde con lo que hay en ella. */
const CACHE = 'extras';
const PARALLEL = 4;

/** Lo que falta para que todo funcione sin conexión, en bytes. null hasta saberlo. */
export const extras = createStore<{ missing: number; total: number; downloading: boolean } | null>(
  null,
);

/** Aún no están en los tipos de TypeScript, y Safari y Firefox no lo tienen. */
interface Connection extends EventTarget {
  type?: string;
  saveData?: boolean;
}
const connection = (navigator as { connection?: Connection }).connection;

/**
 * En un ordenador, como siempre. En un móvil o una tableta, solo con wifi, si el navegador lo dice, o
 * si la persona lo ha pedido.
 */
export function shouldDownloadAll(): boolean {
  if (getPreferences().offlineAll) return true;
  if (connection?.saveData) return false;
  if (!matchMedia('(hover: none) and (pointer: coarse)').matches) return true;
  return connection?.type === 'wifi' || connection?.type === 'ethernet';
}

/** `python-Bx3_k2Qa.js` y `python-9dKe-1Zz.js` son el mismo archivo en dos versiones. */
const withoutHash = (url: string): string => url.replace(/-[\w-]{8}(\.\w+)$/, '$1');

/** Lista de esta versión: la guarda el service worker, así que coincide con sus archivos. */
async function readSizes(): Promise<Map<string, number>> {
  const response = await fetch('/extras.json');
  if (!response.ok) throw new Error('No está la lista de archivos');
  return new Map(Object.entries((await response.json()) as Record<string, number>));
}

async function download(all: boolean, signal: AbortSignal): Promise<void> {
  const sizes = await readSizes();
  const cache = await caches.open(CACHE);
  const saved = new Set((await cache.keys()).map(({ url }) => new URL(url).pathname));
  const old = [...saved].filter((url) => !sizes.has(url));
  // Al cambiar de versión, lo que ya se usaba tiene que seguir funcionando sin conexión.
  const before = new Set(old.map(withoutHash));
  // Lo que pidió esta página antes de que el service worker la controlara no se guardó.
  const loaded = new Set(
    performance.getEntriesByType('resource').map(({ name }) => new URL(name).pathname),
  );
  const pending = [...sizes.keys()].filter((url) => !saved.has(url));
  const wanted = pending.filter(
    (url) => all || loaded.has(url) || before.has(withoutHash(url)),
  );
  const sum = (urls: readonly string[]) =>
    urls.reduce((bytes, url) => bytes + (sizes.get(url) ?? 0), 0);
  const total = sum([...sizes.keys()]);
  let missing = sum(pending);
  const report = (downloading: boolean) => {
    extras.set({ missing, total, downloading });
  };
  report(wanted.length > 0);
  try {
    const next = wanted.values();
    const worker = async () => {
      for (const url of next) {
        signal.throwIfAborted();
        await cache.add(new Request(url, { signal }));
        missing -= sizes.get(url) ?? 0;
        report(true);
      }
    };
    // Hasta que terminen todas, también si una falla: ninguna puede quedar en marcha.
    const results = await Promise.allSettled(Array.from({ length: PARALLEL }, worker));
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) throw failed.reason;
    // Después: si se corta la descarga, lo anterior aún sirve para saber qué se usaba.
    for (const url of old) await cache.delete(url);
  } finally {
    report(false);
  }
}

let queue = Promise.resolve();
let stop = new AbortController();

/** En cola: dos a la vez pedirían lo mismo. Si falla, se intenta de nuevo al abrir la aplicación. */
export function updateExtras(): Promise<void> {
  stop = stop.signal.aborted ? new AbortController() : stop;
  const { signal } = stop;
  queue = queue
    .then(() => download(shouldDownloadAll(), signal))
    .catch((error: unknown) => {
      if (!signal.aborted) logFailure('network', error);
    });
  return queue;
}

/**
 * Antes de activar una versión nueva: con descargas en marcha, Chrome deja la versión anterior
 * activa para siempre. Lo que falte se pide al recargar.
 */
export function stopExtras(): Promise<void> {
  stop.abort();
  return queue;
}

/** Lo ha pedido la persona: también se mantiene completo en las versiones siguientes. */
export function downloadEverything(): Promise<void> {
  setPreferences({ offlineAll: true });
  return updateExtras();
}

/** Cuando el service worker ya controla la página. */
export function watchExtras(): void {
  void updateExtras();
  // Al llegar a casa, por ejemplo.
  connection?.addEventListener('change', () => {
    if (extras.get()?.missing && shouldDownloadAll()) void updateExtras();
  });
}
