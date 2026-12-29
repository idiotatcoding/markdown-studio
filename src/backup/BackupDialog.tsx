import { useEffect, useState } from 'react';
import { attempt } from '../documents/actions';
import { onBackupChanged } from '../documents/changes';
import { useI18n } from '../i18n';
import { useVaultI18n } from '../i18n/vault';
import { usePreferences } from '../state/preferences';
import type { Timestamp } from '../types';
import { type BackupError, type ParsedBackup, parseBackup } from './format';
import { type BackupReport, downloadBackup, getLastBackup, importBackup, type Outcome } from './vault';

const ORDER: Outcome[] = ['damaged', 'conflict', 'recovered', 'added', 'kept', 'same'];

function Report({ report }: { report: BackupReport }) {
  const v = useVaultI18n();
  return (
    <section aria-labelledby="backup-report">
      <h3 id="backup-report" tabIndex={-1} ref={(heading) => heading?.focus()}>
        {v.report}
      </h3>
      {report.documents.length === 0 && <p>{v.backupEmpty}</p>}
      {ORDER.map((outcome) => {
        const entries = report.documents.filter((entry) => entry.outcome === outcome);
        if (entries.length === 0) return null;
        return (
          <details key={outcome} open={outcome !== 'same' && outcome !== 'added'}>
            <summary>{v.outcomes[outcome](entries.length)}</summary>
            <ul>
              {entries.map(({ nombre, savedAs }, index) => (
                <li key={index}>{savedAs ? v.savedAs(nombre, savedAs) : nombre}</li>
              ))}
            </ul>
          </details>
        );
      })}
      <ul>
        <li>{v.assetsAdded(report.assets.added)}</li>
        {report.assets.conflicts > 0 && <li>{v.assetConflicts(report.assets.conflicts)}</li>}
        {report.themes.added > 0 && <li>{v.themesAdded(report.themes.added)}</li>}
        {report.themes.conflicts > 0 && <li>{v.themeConflicts(report.themes.conflicts)}</li>}
        {report.unreadable > 0 && <li>{v.unreadable(report.unreadable)}</li>}
      </ul>
    </section>
  );
}

export default function BackupDialog() {
  const t = useI18n();
  const v = useVaultI18n();
  const { locale } = usePreferences();
  const [last, setLast] = useState<Timestamp | null>(null);
  const [error, setError] = useState<BackupError | 'unreadable-file' | null>(null);
  const [backup, setBackup] = useState<ParsedBackup | null>(null);
  const [settings, setSettings] = useState(false);
  const [report, setReport] = useState<BackupReport | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const load = () => {
      getLastBackup().then(setLast, () => undefined);
    };
    load();
    return onBackupChanged(load);
  }, []);

  const format = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    await attempt(work);
    setBusy(false);
  };

  const choose = (file: File) =>
    run(async () => {
      setReport(null);
      setBackup(null);
      setError(null);
      let text: string;
      try {
        text = await file.text();
      } catch {
        setError('unreadable-file');
        return;
      }
      const parsed = await parseBackup(text);
      if (typeof parsed === 'string') setError(parsed);
      else setBackup(parsed);
    });

  const createdAt = backup ? Date.parse(backup.createdAt) : NaN;
  return (
    <>
      <h3>{v.export}</h3>
      <p>{v.backupContents}</p>
      <p>{last === null ? v.noBackup : v.lastBackup(format.format(last))}</p>
      <button
        type="button"
        className="button button-primary"
        disabled={busy}
        onClick={() => void run(downloadBackup)}
      >
        {v.downloadBackup}
      </button>

      <h3>{v.import}</h3>
      <p>{v.importHint}</p>
      <label className="form">
        {v.backupFile}
        <input
          type="file"
          accept=".json,application/json"
          disabled={busy}
          onChange={(event) => {
            const [file] = event.target.files ?? [];
            event.target.value = '';
            if (file) void choose(file);
          }}
        />
      </label>
      {error && <p role="alert">{v.backupErrors[error]}</p>}
      {backup && (
        <div className="backup-preview" role="status">
          <p>
            {v.backupSummary(
              Number.isNaN(createdAt) ? '?' : format.format(createdAt),
              backup.documents.length,
              backup.assets.length,
            )}
          </p>
          <p>{backup.intact ? v.checksumOk : v.checksumFailed}</p>
          {backup.settings && (
            <label className="check">
              <input
                type="checkbox"
                checked={settings}
                onChange={(event) => {
                  setSettings(event.target.checked);
                }}
              />
              {v.restoreSettings}
            </label>
          )}
          <button
            type="button"
            className="button button-primary"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                setReport(
                  await importBackup(backup, {
                    settings,
                    untitled: t.untitled,
                    damaged: v.damagedName,
                  }),
                );
                setBackup(null);
              })
            }
          >
            {v.importBackup}
          </button>
        </div>
      )}
      {report && <Report report={report} />}
    </>
  );
}
