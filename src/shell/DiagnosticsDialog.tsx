import { useCallback, useEffect, useState } from 'react';
import { version } from '../../package.json';
import { safariMayDelete } from '../backup/safari';
import { useI18n } from '../i18n';
import { useVaultI18n } from '../i18n/vault';
import { extras } from '../pwa/extras';
import { type LogEntry, type Metric, readLog } from '../state/log';
import { usePreferences } from '../state/preferences';
import { read } from '../storage/database';
import { SCHEMA_VERSION } from '../types';
import { downloadJson } from '../ui/download';

type Offline = 'ready' | 'basic' | 'pending' | 'unavailable';

interface Report {
  offline: Offline;
  log: LogEntry[];
  persisted: boolean | null;
  usage: number | null;
  quota: number | null;
  counts: { documents: number; snapshots: number; assets: number; tombstones: number } | null;
}

const METRICS: readonly Metric[] = ['start', 'render', 'save'];

function timesOf(log: LogEntry[], name: Metric) {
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
  if (!registration.active) return 'pending';
  return extras.get()?.missing === 0 ? 'ready' : 'basic';
}

async function inspect(): Promise<Report> {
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

export default function DiagnosticsDialog() {
  const t = useI18n();
  const v = useVaultI18n();
  const { locale } = usePreferences();
  const [report, setReport] = useState<Report | null>(null);
  const [denied, setDenied] = useState(false);

  const load = useCallback(() => {
    void inspect().then(setReport);
  }, []);
  useEffect(load, [load]);
  if (!report) return null;

  const megabytes = (bytes: number | null) =>
    bytes === null
      ? v.unknown
      : `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(bytes / 1e6)} MB`;
  const { offline, log, persisted, usage, quota, counts } = report;
  const milliseconds = (ms: number) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(ms);
  const metrics = METRICS.map((name) => ({ name, ...timesOf(log, name) }));
  const failures = log.filter((entry) => entry.kind === 'failure').reverse();
  const offlineText = {
    ready: v.offlineReady,
    basic: v.offlineBasic,
    pending: v.offlinePending,
    unavailable: v.offlineUnavailable,
  }[offline];
  const rows: [string, string | number][] = [
    [v.protectedStorage, persisted === null ? v.unknown : persisted ? v.yes : v.no],
    [v.offline, offlineText],
    [v.spaceUsed, megabytes(usage)],
    [v.spaceAvailable, megabytes(quota)],
    [t.documents, counts?.documents ?? v.unknown],
    [v.savedVersions, counts?.snapshots ?? v.unknown],
    [v.images, counts?.assets ?? v.unknown],
    [v.tombstones, counts?.tombstones ?? v.unknown],
    [v.dataFormat, SCHEMA_VERSION],
    [v.appVersion, version],
  ];
  return (
    <>
      <dl className="diagnostics">
        {rows.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="hint">{persisted ? v.protectedHint : v.unprotectedHint}</p>
      {safariMayDelete() && <p className="hint">{v.safariNotice}</p>}
      {persisted === false && (
        <button
          type="button"
          className="button"
          onClick={() => {
            void navigator.storage.persist().then((granted) => {
              setDenied(!granted);
              load();
            });
          }}
        >
          {v.requestProtection}
        </button>
      )}
      <p role="status">{denied ? v.protectionDenied : ''}</p>

      <h3>{v.activity}</h3>
      <p className="hint">{v.activityHint}</p>
      <dl className="diagnostics">
        {metrics
          .filter(({ count }) => count > 0)
          .map(({ name, count, median, p95 }) => (
            <div key={name}>
              <dt>{v.metrics[name]}</dt>
              <dd>
                {name === 'start'
                  ? `${milliseconds(median)} ms`
                  : v.timing(milliseconds(median), milliseconds(p95), count)}
              </dd>
            </div>
          ))}
      </dl>
      {failures.length === 0 ? (
        <p>{v.noFailures}</p>
      ) : (
        <details>
          <summary>{v.failureCount(failures.length)}</summary>
          <ul className="failures">
            {failures.map(({ at, name, error }, index) => (
              <li key={index}>
                <time dateTime={new Date(at).toISOString()}>
                  {new Date(at).toLocaleTimeString(locale)}
                </time>{' '}
                {v.failures[name]}
                {error && ` (${error})`}
              </li>
            ))}
          </ul>
        </details>
      )}
      <button
        type="button"
        className="button"
        onClick={() => {
          downloadJson(
            {
              type: 'markdown-studio-diagnostics',
              createdAt: new Date().toISOString(),
              version,
              schemaVersion: SCHEMA_VERSION,
              userAgent: navigator.userAgent,
              online: navigator.onLine,
              ...report,
            },
            'markdown-studio-diagnostico',
          );
        }}
      >
        {v.downloadDiagnostics}
      </button>
      <p className="hint">{v.diagnosticsHint}</p>
    </>
  );
}
