import { useCallback, useEffect, useState } from 'react';
import { version } from '../../package.json';
import { useI18n } from '../i18n';
import { useVaultI18n } from '../i18n/vault';
import { usePreferences } from '../state/preferences';
import { read } from '../storage/database';
import { SCHEMA_VERSION } from '../types';

interface Report {
  persisted: boolean | null;
  usage: number | null;
  quota: number | null;
  counts: { documents: number; snapshots: number; assets: number; tombstones: number } | null;
}

async function inspect(): Promise<Report> {
  const storage = (navigator as { storage?: StorageManager }).storage;
  const [persisted, estimate, counts] = await Promise.all([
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
  return { persisted, usage: estimate?.usage ?? null, quota: estimate?.quota ?? null, counts };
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
  const { persisted, usage, quota, counts } = report;
  const rows: [string, string | number][] = [
    [v.protectedStorage, persisted === null ? v.unknown : persisted ? v.yes : v.no],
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
    </>
  );
}
