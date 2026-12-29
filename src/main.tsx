import { StrictMode, startTransition } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { startSession } from './documents/session';
import { loadLocale } from './i18n';
import { listenToFailures, logMetric } from './state/log';
import { getPreferences } from './state/preferences';
import { trackKeyboard } from './ui/keyboardFocus';
import './styles.css';

const MAINTENANCE_DELAY = 30_000;

const root = document.getElementById('root');
if (!root) throw new Error('Falta el elemento #root');

listenToFailures();
trackKeyboard();

// Sin conexión y sin la caché, mejor en español que nada.
await loadLocale(getPreferences().locale).catch(() => undefined);

// Se lee el documento antes de pintar: mostrar un editor vacío invitaría a escribir en él.
await startSession();
logMetric('start', performance.now()); // Desde que se pidió la página.

// Como transición, React reparte el primer renderizado en tareas cortas y no bloquea la página.
startTransition(() => {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});

setTimeout(() => {
  // Si falla, se repetirá en el siguiente inicio.
  import('./documents/maintenance').then(({ default: maintain }) => maintain()).catch(() => undefined);
}, MAINTENANCE_DELAY);
