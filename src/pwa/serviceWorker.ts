import { flush } from '../documents/session';
import { logFailure } from '../state/log';
import { createStore } from '../state/store';
import { stopExtras, watchExtras } from './extras';

/** Hay una versión nueva descargada, a la espera de que la persona la acepte. */
export const updateReady = createStore(false);

const CHECK_EVERY = 60 * 60 * 1000;

let registration: ServiceWorkerRegistration | null = null;
let accepted = false;

/** Nunca se recarga con texto sin guardar. Devuelve false si queda algo pendiente. */
async function reload(): Promise<boolean> {
  if (!(await flush())) return false;
  location.reload();
  return true;
}

/** Aplica la versión nueva. Devuelve false si el texto no se puede guardar y no se ha cambiado nada. */
export async function applyUpdate(): Promise<boolean> {
  const waiting = registration?.waiting;
  // Otra pestaña ya la activó: aquí solo falta recargar.
  if (!waiting) return reload();
  if (!(await flush())) return false;
  await stopExtras();
  accepted = true;
  waiting.postMessage({ type: 'SKIP_WAITING' }); // Sigue en `controllerchange`.
  return true;
}

function watch(worker: ServiceWorker | null): void {
  worker?.addEventListener('statechange', () => {
    // Sin controlador es la primera instalación: no hay versión anterior que sustituir.
    if (worker.state !== 'installed' || !navigator.serviceWorker.controller) return;
    // En todas las ventanas: la que acepte la versión nueva no puede parar las descargas de otra.
    void stopExtras();
    updateReady.set(true);
  });
}

async function register(): Promise<void> {
  const { serviceWorker } = navigator;
  let controlled = serviceWorker.controller !== null;
  serviceWorker.addEventListener('controllerchange', () => {
    if (!controlled) {
      controlled = true; // Primera instalación: la página ya es de esta versión.
      return;
    }
    // Si la aceptaron en otra pestaña, una ventana a la vista no se recarga sin permiso.
    if (accepted || document.hidden) {
      void reload().then((done) => {
        if (!done) updateReady.set(true);
      });
    } else updateReady.set(true);
  });

  const found = await serviceWorker.register('/sw.js');
  registration = found;
  if (found.waiting && serviceWorker.controller) updateReady.set(true);
  watch(found.installing);
  found.addEventListener('updatefound', () => {
    watch(found.installing);
  });

  // Con la aplicación ya guardada, el resto. Sin controlador, la lista podría ser de otra versión.
  void serviceWorker.ready.then(() => {
    if (serviceWorker.controller) watchExtras();
    else serviceWorker.addEventListener('controllerchange', watchExtras, { once: true });
  });

  // Una aplicación instalada puede pasar días abierta sin navegar, que es cuando se comprueba.
  let checked = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || Date.now() - checked < CHECK_EVERY) return;
    checked = Date.now();
    found.update().catch((error: unknown) => {
      logFailure('network', error);
    });
  });
}

/** Tras la carga, para que descargar la copia sin conexión no la retrase. */
export function startServiceWorker(): void {
  // Los contextos no seguros no tienen `serviceWorker`.
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const start = () => {
    register().catch((error: unknown) => {
      logFailure('network', error);
    });
  };
  if (document.readyState === 'complete') start();
  else addEventListener('load', start, { once: true });
}
