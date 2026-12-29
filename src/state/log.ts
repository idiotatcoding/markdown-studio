import type { Timestamp } from '../types';

/** Operaciones que se miden. */
export type Metric = 'start' | 'render' | 'save';
/** Fallos que se anotan. `network` incluye las partes de la aplicación que no se descargan. */
export type Failure = 'render' | 'save' | 'storage' | 'network' | 'sync' | 'interface' | 'unexpected';

export type LogEntry =
  | { at: Timestamp; kind: 'metric'; name: Metric; ms: number }
  | { at: Timestamp; kind: 'failure'; name: Failure; error?: string };

/** Caben unos minutos de escritura; los fallos tienen su propio cupo para que no los desplace. */
const CAPACITY = { metric: 200, failure: 100 };

const buffers: Record<LogEntry['kind'], LogEntry[]> = { metric: [], failure: [] };

function push(entry: LogEntry): void {
  const buffer = buffers[entry.kind];
  buffer.push(entry);
  if (buffer.length > CAPACITY[entry.kind]) buffer.shift();
}

export function logMetric(name: Metric, ms: number): void {
  push({ at: Date.now(), kind: 'metric', name, ms: Math.round(ms * 10) / 10 });
}

/**
 * Del error solo se guarda el tipo si es uno estándar: el mensaje, o un nombre puesto por otro
 * código, podrían contener texto del documento, una dirección o un token.
 */
export function logFailure(name: Failure, error?: unknown): void {
  const type = error instanceof Error || error instanceof DOMException ? error.name : '';
  push({
    at: Date.now(),
    kind: 'failure',
    name,
    ...(/^[A-Z][A-Za-z]{2,40}(Error|Exception)$/.test(type) || type === 'Error' ? { error: type } : {}),
  });
}

/** Del más antiguo al más reciente. */
export const readLog = (): LogEntry[] =>
  [...buffers.metric, ...buffers.failure].sort((a, b) => a.at - b.at);

export function clearLog(): void {
  buffers.metric.length = 0;
  buffers.failure.length = 0;
}

/** Fallos que nadie más atiende. Vite avisa con `vite:preloadError` de lo que no se descarga. */
export function listenToFailures(): void {
  addEventListener('vite:preloadError', ({ payload }) => {
    logFailure('network', payload);
  });
  addEventListener('error', ({ error, message }) => {
    // No es un fallo: el navegador entrega el resto de medidas en el fotograma siguiente.
    if (message.startsWith('ResizeObserver loop')) return;
    logFailure('unexpected', error);
  });
  addEventListener('unhandledrejection', ({ reason }) => {
    logFailure('unexpected', reason);
  });
}
