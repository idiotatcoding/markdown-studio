import { useCallback, useEffect, useState } from 'react';
import { version } from '../../package.json';
import { safariMayDelete } from '../backup/safari';
import { useI18n } from '../i18n';
import { useVaultI18n } from '../i18n/vault';
import { usePreferences } from '../state/preferences';
import { SCHEMA_VERSION } from '../types';
import { downloadJson } from '../ui/download';
import { inspect, METRICS, type Report, timesOf } from './diagnostics';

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

  const size = (bytes: number | null) => {
    if (bytes === null) return v.unknown;
    const [value, unit] = bytes < 1e9 ? [bytes / 1e6, 'MB'] : [bytes / 1e9, 'GB'];
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)} ${unit}`;
  };
  const { offline, log, persisted, usage, quota, counts } = report;
  const milliseconds = (ms: number) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(ms);
  const metrics = METRICS.map((name) => ({ name, ...timesOf(log, name) }));
  const failures = log.filter((entry) => entry.kind === 'failure').reverse();
  const offlineText = {
    ready: v.offlineReady,
    pending: v.offlinePending,
    unavailable: v.offlineUnavailable,
  }[offline];
  const rows: [string, string | number][] = [
    [v.protectedStorage, persisted === null ? v.unknown : persisted ? v.yes : v.no],
    [v.offline, offlineText],
    [v.spaceUsed, size(usage)],
    [v.spaceAvailable, size(quota)],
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
