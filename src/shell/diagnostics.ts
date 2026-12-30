import { type LogEntry, type Metric, readLog } from '../state/log';
import { read } from '../storage/database';

type Offline = 'ready' | 'pending' | 'unavailable';

export interface Report {
  offline: Offline;
  log: LogEntry[];
  persisted: boolean | null;
  usage: number | null;
  quota: number | null;
  counts: { documents: number; snapshots: number; assets: number; tombstones: number } | null;
}

export const METRICS: readonly Metric[] = ['start', 'render', 'save'];

/** Cuánto suele tardar una operación y cuánto en el peor 5 % de los casos. */
export function timesOf(log: LogEntry[], name: Metric) {
  const times = log
    .flatMap((entry) => (entry.kind === 'metric' && entry.name === name ? [entry.ms] : []))
    .sort((a, b) => a - b);
  const at = (part: number) => times[Math.min(times.length - 1, Math.floor(times.length * part))] ?? 0;
  return { count: times.length, median: at(0.5), p95: at(0.95) };
}

async function offlineState(): Promise<Offline> {
  const { serviceWorker } = navigator as { serviceWorker?: ServiceWorkerContainer };
  const registration = await serviceWorker?.getRegistration().catch(() => undefined);
  if (!registration) return 'unavailable';
  return registration.active ? 'ready' : 'pending';
}

/** Lo que se sabe de este dispositivo. No incluye nada de los documentos. */
export async function inspect(): Promise<Report> {
  const storage = (navigator as { storage?: StorageManager }).storage;
  const [offline, persisted, estimate, counts] = await Promise.all([
    offlineState(),
    storage?.persisted().catch(() => null) ?? null,
    storage?.estimate().catch(() => null) ?? null,
    read(async (tx) => {
      const [documents, snapshots, assets, tombstones] = await Promise.all([
        tx.objectStore('docs').count(),
        tx.objectStore('snapshots').count(),
        tx.objectStore('assets').count(),
        tx.objectStore('tombstones').count(),
      ]);
      return { documents, snapshots, assets, tombstones };
    }).catch(() => null),
  ]);
  return {
    offline,
    log: readLog(),
    persisted,
    usage: estimate?.usage ?? null,
    quota: estimate?.quota ?? null,
    counts,
  };
}
