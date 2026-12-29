import { siGoogledrive } from 'simple-icons';
import { type SyntheticEvent, useEffect, useId, useState } from 'react';
import { attempt } from '../documents/actions';
import { library } from '../documents/library';
import { useSyncI18n, type SyncDictionary } from '../i18n/sync';
import { openDialog } from '../state/dialog';
import { usePreferences } from '../state/preferences';
import type { DriveSettings, SyncStatus } from '../types';
import { loadIdentity } from './auth';
import { connectDrive, disconnectDrive, saveSettings, syncNow } from './controller';
import { conflictName, DEFAULT_FOLDER, driveSettings, syncConflicts, syncStatus } from './state';

const CONSOLE = 'https://console.cloud.google.com/auth/clients';
const CLIENT_ID = /^[\w-]+\.apps\.googleusercontent\.com$/;

function statusText(status: SyncStatus, s: SyncDictionary): string {
  switch (status.kind) {
    case 'disconnected':
      return s.status.disconnected;
    case 'idle':
      return s.status.idle;
    case 'syncing':
      return status.total > 0 ? s.syncing(status.done, status.total) : s.status.starting;
    case 'paused':
      return status.reason === 'offline' ? s.status.offline : s.status.tokenExpired;
    case 'error':
      return status.failed ? s.failed(status.failed) : s.errors[status.reason];
  }
}

function Guide() {
  const s = useSyncI18n();
  return (
    <details>
      <summary>{s.guide}</summary>
      <ol className="guide">
        {s.steps.map((step, index) => (
          <li key={step}>
            {step}
            {index === 3 && <code>{location.origin}</code>}
          </li>
        ))}
      </ol>
      <p>
        <a href={CONSOLE} target="_blank" rel="noopener noreferrer">
          {s.openConsole}
        </a>
      </p>
    </details>
  );
}

function SettingsForm({ settings }: { settings: DriveSettings }) {
  const s = useSyncI18n();
  const id = useId();
  const [clientId, setClientId] = useState(settings.clientId);
  const [folderName, setFolderName] = useState(settings.folderName);
  const [status, setStatus] = useState('');
  const [invalid, setInvalid] = useState(false);
  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    const next = clientId.trim();
    setInvalid(!CLIENT_ID.test(next));
    setStatus('');
    if (!CLIENT_ID.test(next)) return;
    const folder = folderName.trim() || DEFAULT_FOLDER;
    setFolderName(folder);
    void attempt(() => saveSettings({ clientId: next, folderName: folder })).then((result) => {
      if (result !== null) setStatus(s.saved);
    });
  };
  return (
    <form className="form" onSubmit={submit} noValidate>
      <label htmlFor={`${id}-client`}>{s.clientId}</label>
      <input
        id={`${id}-client`}
        className="input"
        autoComplete="off"
        spellCheck={false}
        value={clientId}
        aria-invalid={invalid}
        aria-describedby={`${id}-hint`}
        onChange={(event) => {
          setClientId(event.target.value);
        }}
      />
      <p id={`${id}-hint`} className={invalid ? 'field-error' : 'hint'} role={invalid ? 'alert' : undefined}>
        {invalid ? s.clientIdInvalid : s.clientIdHint}
      </p>
      <label htmlFor={`${id}-folder`}>{s.folderName}</label>
      <input
        id={`${id}-folder`}
        className="input"
        autoComplete="off"
        maxLength={100}
        value={folderName}
        onChange={(event) => {
          setFolderName(event.target.value);
        }}
      />
      <div className="dialog-actions">
        <p role="status">{status}</p>
        <button type="submit" className="button">
          {s.save}
        </button>
      </div>
    </form>
  );
}

function Connection({ settings }: { settings: DriveSettings }) {
  const s = useSyncI18n();
  const { locale } = usePreferences();
  const status = syncStatus.use();
  const [message, setMessage] = useState('');
  // La ventana de Google debe abrirse en la misma pulsación: su script tiene que estar ya cargado.
  useEffect(() => {
    loadIdentity().catch(() => undefined); // Al pulsar se vuelve a intentar y se explica.
  }, []);

  const connected = status.kind !== 'disconnected' && status.kind !== 'paused';
  const { lastSyncAt } = settings;
  const date = lastSyncAt
    ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(lastSyncAt)
    : null;
  const connect = () => {
    setMessage('');
    void connectDrive().then((error) => {
      if (error) setMessage(s.connectErrors[error]);
    });
  };
  return (
    <>
      <p role="status">{message || statusText(status, s)}</p>
      <p className="hint">{date ? s.lastSync(date) : s.neverSynced}</p>
      <div className="dialog-actions sync-actions">
        {connected || (status.kind === 'paused' && status.reason === 'offline') ? (
          <button
            type="button"
            className="button button-primary"
            // Sin `disabled`: al terminar, el foco seguiría en el botón.
            aria-disabled={status.kind === 'syncing'}
            onClick={() => {
              setMessage('');
              if (status.kind !== 'syncing') void syncNow();
            }}
          >
            {s.syncNow}
          </button>
        ) : (
          <button type="button" className="button button-primary" onClick={connect}>
            {lastSyncAt ? s.reconnect : s.connect}
          </button>
        )}
      </div>
    </>
  );
}

function Conflicts() {
  const s = useSyncI18n();
  const conflicts = syncConflicts.use();
  const { docs } = library.use();
  if (conflicts.length === 0) return null;
  return (
    <section>
      <h4>{s.conflicts}</h4>
      <ul>
        {conflicts.map((conflict) => (
          <li key={conflict.docId}>
            <button
              type="button"
              className="link-button"
              aria-haspopup="dialog"
              onClick={() => {
                openDialog({ name: 'conflict', docId: conflict.docId });
              }}
            >
              {s.resolve(conflictName(conflict, docs))}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function SyncSettings() {
  const s = useSyncI18n();
  const id = useId();
  const settings = driveSettings.use();
  const [message, setMessage] = useState('');
  if (!settings) return null;
  const { enabled, clientId, autoSync } = settings;
  const toggle = (on: boolean) => {
    setMessage('');
    if (on) void attempt(() => saveSettings({ enabled: true }));
    else {
      void attempt(disconnectDrive).then((revoked) => {
        if (revoked !== null) setMessage(revoked ? s.disconnected : s.notRevoked);
      });
    }
  };
  return (
    <section className="sync" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>
        <svg viewBox="0 0 24 24" width={20} height={20} fill="currentColor" aria-hidden="true">
          <path d={siGoogledrive.path} />
        </svg>
        {s.title}
      </h3>
      <p>{s.intro}</p>
      <label className="check">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(event) => {
            toggle(event.target.checked);
          }}
        />
        {s.enable}
      </label>
      <p role="status">{message}</p>
      {enabled && (
        <>
          <Guide />
          <SettingsForm settings={settings} />
          <label className="check">
            <input
              type="checkbox"
              checked={autoSync}
              onChange={(event) => {
                void attempt(() => saveSettings({ autoSync: event.target.checked }));
              }}
            />
            {s.autoSync}
          </label>
          {clientId && <Connection key={clientId} settings={settings} />}
          <Conflicts />
          <button
            type="button"
            className="button"
            onClick={() => {
              toggle(false);
            }}
          >
            {s.disconnect}
          </button>
          <details>
            <summary>{s.limits}</summary>
            <ul>
              {s.limitList.map((limit) => (
                <li key={limit}>{limit}</li>
              ))}
            </ul>
          </details>
        </>
      )}
      <p className="hint">{s.privacy}</p>
    </section>
  );
}
