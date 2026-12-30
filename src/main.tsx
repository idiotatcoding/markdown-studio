import { StrictMode, startTransition } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { startSession } from './documents/session';
import { loadFormatted } from './editor/formatted/mode';
import { loadLocale } from './i18n';
import { listenToFailures, logMetric } from './state/log';
import { getPreferences } from './state/preferences';
import { startSync } from './sync/start';
import { trackKeyboard } from './ui/keyboardFocus';
import './styles.css';

const MAINTENANCE_DELAY = 30_000;
const DIALOGS_DELAY = 500;

const root = document.getElementById('root');
if (!root) throw new Error('Falta el elemento #root');

if (matchMedia('(pointer: coarse)').matches) {
  // Sin ello, en Safari el teclado tapa la barra de formato.
  import('./ui/visibleArea').then(
    ({ followVisibleArea }) => {
      followVisibleArea();
    },
    () => undefined,
  );
}

listenToFailures();
trackKeyboard();

// Sin conexión y sin la caché, mejor en español que nada.
await Promise.allSettled([
  loadLocale(getPreferences().locale),
  // Si llegara después, el texto se movería.
  getPreferences().formatted && loadFormatted(),
]);

// Se lee el documento antes de pintar: mostrar un editor vacío invitaría a escribir en él.
const stored = await startSession();
logMetric('start', performance.now()); // Desde que se pidió la página.
if (stored) startSync().catch(() => undefined);

// Como transición, React reparte el primer renderizado en tareas cortas y no bloquea la página.
startTransition(() => {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});

// Con su marco ya descargado, una ventana se abre al instante y lo que se teclea no cae en el documento.
setTimeout(() => void import('./shell/dialogs').catch(() => undefined), DIALOGS_DELAY);

setTimeout(() => {
  // Si falla, se repetirá en el siguiente inicio.
  import('./documents/maintenance').then(({ default: maintain }) => maintain()).catch(() => undefined);
}, MAINTENANCE_DELAY);
