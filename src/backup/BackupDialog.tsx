import { type SyntheticEvent, useEffect, useId, useState } from 'react';
import { attempt } from '../documents/writes';
import { onBackupChanged } from '../documents/changes';
import { useI18n } from '../i18n';
import { useVaultI18n } from '../i18n/vault';
import { usePreferences } from '../state/preferences';
import type { Timestamp } from '../types';
import { decryptBackup, type DecryptError, isEncrypted } from './encryption';
import { type BackupError, type ParsedBackup, parseBackup } from './format';
import { type BackupReport, importBackup, type Outcome } from './import';
import { downloadBackup, downloadMarkdownZip, getBackupOptions, getLastBackup } from './vault';

const ORDER: Outcome[] = ['damaged', 'conflict', 'recovered', 'added', 'kept', 'same'];

/** Fuera del componente: con una función nueva en cada render, el foco volvería aquí cada vez. */
const focus = (element: HTMLElement | null) => {
  element?.focus();
};

function Report({ report }: { report: BackupReport }) {
  const v = useVaultI18n();
  return (
    <section aria-labelledby="backup-report">
      <h3 id="backup-report" tabIndex={-1} ref={focus}>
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
        {report.snapshots > 0 && <li>{v.snapshotsAdded(report.snapshots)}</li>}
        {report.unreadable > 0 && <li>{v.unreadable(report.unreadable)}</li>}
      </ul>
    </section>
  );
}

const MIN_PASSWORD = 8;

function ExportForm({
  busy,
  onExport,
}: {
  busy: boolean;
  onExport: (history: boolean, password: string) => Promise<void>;
}) {
  const v = useVaultI18n();
  const id = useId();
  const [options, setOptions] = useState({ history: false, encrypted: false });
  const [password, setPassword] = useState('');
  const [repeated, setRepeated] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    getBackupOptions().then(setOptions, () => undefined);
  }, []);

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (options.encrypted && password.length < MIN_PASSWORD) setError(v.shortPassword(MIN_PASSWORD));
    else if (options.encrypted && password !== repeated) setError(v.differentPasswords);
    else {
      setError('');
      void onExport(options.history, options.encrypted ? password : '');
    }
  };
  return (
    <form className="backup-export" onSubmit={submit}>
      {(
        [
          ['history', v.includeHistory],
          ['encrypted', v.protectBackup],
        ] as const
      ).map(([name, label]) => (
        <label key={name} className="check">
          <input
            type="checkbox"
            checked={options[name]}
            onChange={(event) => {
              setOptions({ ...options, [name]: event.target.checked });
            }}
          />
          {label}
        </label>
      ))}
      {options.encrypted && (
        <>
          <p id={`${id}-hint`} className="hint">
            {v.passwordHint}
          </p>
          <label className="form">
            {v.password}
            <input
              type="password"
              className="input"
              autoComplete="new-password"
              aria-describedby={`${id}-hint`}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
              }}
            />
          </label>
          <label className="form">
            {v.repeatPassword}
            <input
              type="password"
              className="input"
              autoComplete="new-password"
              value={repeated}
              onChange={(event) => {
                setRepeated(event.target.value);
              }}
            />
          </label>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
        </>
      )}
      <button type="submit" className="button button-primary" disabled={busy}>
        {v.downloadBackup}
      </button>
    </form>
  );
}

function UnlockForm({
  busy,
  onUnlock,
}: {
  busy: boolean;
  onUnlock: (password: string) => Promise<void>;
}) {
  const v = useVaultI18n();
  const [password, setPassword] = useState('');
  return (
    <form
      className="backup-export"
      onSubmit={(event) => {
        event.preventDefault();
        void onUnlock(password);
      }}
    >
      <label className="form">
        {v.backupPassword}
        <input
          type="password"
          className="input"
          autoComplete="current-password"
          autoFocus
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
          }}
        />
      </label>
      <button type="submit" className="button" disabled={busy || password === ''}>
        {v.unlock}
      </button>
    </form>
  );
}

export default function BackupDialog() {
  const t = useI18n();
  const v = useVaultI18n();
  const { locale } = usePreferences();
  const [last, setLast] = useState<Timestamp | null>(null);
  const [error, setError] = useState<BackupError | DecryptError | 'unreadable-file' | null>(
    null,
  );
  /** Archivo que espera su contraseña. */
  const [locked, setLocked] = useState<File | null>(null);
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

  const open = async (file: Blob) => {
    const parsed = await parseBackup(file).catch(() => 'unreadable-file' as const);
    if (typeof parsed === 'string') setError(parsed);
    else setBackup(parsed);
  };

  const unlock = (file: Blob, password: string) =>
    run(async () => {
      setError(null);
      const result = await decryptBackup(file, password).catch(() => 'unreadable-file' as const);
      if (typeof result === 'string') setError(result);
      else {
        setLocked(null);
        await open(result);
      }
    });

  const choose = (file: File) =>
    run(async () => {
      setReport(null);
      setBackup(null);
      setLocked(null);
      setError(null);
      if (await isEncrypted(file).catch(() => false)) setLocked(file);
      else await open(file);
    });

  const createdAt = backup ? Date.parse(backup.createdAt) : NaN;
  return (
    <>
      <h3>{v.export}</h3>
      <p>{v.backupContents}</p>
      <p>{last === null ? v.noBackup : v.lastBackup(format.format(last))}</p>
      <ExportForm busy={busy} onExport={(...options) => run(() => downloadBackup(...options))} />

      <h3>{v.markdownZip}</h3>
      <p>{v.markdownZipHint}</p>
      <button
        type="button"
        className="button"
        disabled={busy}
        onClick={() => void run(downloadMarkdownZip)}
      >
        {v.downloadZip}
      </button>

      <h3>{v.import}</h3>
      <p>{v.importHint}</p>
      <label className="form">
        {v.backupFile}
        <input
          type="file"
          disabled={busy}
          onChange={(event) => {
            const [file] = event.target.files ?? [];
            event.target.value = '';
            if (file) void choose(file);
          }}
        />
      </label>
      {locked && <UnlockForm busy={busy} onUnlock={(password) => unlock(locked, password)} />}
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
