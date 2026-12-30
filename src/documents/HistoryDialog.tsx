import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { useVaultI18n } from '../i18n/vault';
import { usePreferences } from '../state/preferences';
import type { DocumentId, MarkdownDocument, Snapshot } from '../types';
import { saveVersion } from './actions';
import { applyContents } from './writes';
import { DiffView } from './DiffView';
import { getDocument, getSnapshots, MAX_SNAPSHOTS, SNAPSHOT_DAYS } from './repository';
import { flush } from './session';

interface Loaded {
  doc: MarkdownDocument;
  snapshots: Snapshot[];
}

export default function HistoryDialog({ docId }: { docId: DocumentId }) {
  const t = useI18n();
  const v = useVaultI18n();
  const { locale } = usePreferences();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  const reload = useCallback(async () => {
    try {
      await flush();
      const [doc, snapshots] = await Promise.all([getDocument(docId), getSnapshots(docId)]);
      if (doc) setLoaded({ doc, snapshots });
    } catch {
      setFailed(true);
    }
  }, [docId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- El estado llega tras leer IndexedDB.
    void reload();
  }, [reload]);

  if (failed) throw new Error('No se ha podido leer el historial');
  if (!loaded) return null;
  const { doc, snapshots } = loaded;
  const selected = snapshots.find(({ id }) => id === selectedId) ?? snapshots[0];
  const format = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'medium' });

  const restore = async (snapshot: Snapshot) => {
    const { contenido, contentHash } = snapshot;
    const changed = await applyContents(
      [{ id: docId, contenido, contentHash, base: doc.contentHash }],
      'before-restore',
    );
    setStatus(changed?.length ? v.versionRestored : t.actionFailed);
    await reload();
  };

  return (
    <div className="history">
      <p className="hint">{v.historyHint(MAX_SNAPSHOTS, SNAPSHOT_DAYS)}</p>
      <button
        type="button"
        className="button"
        onClick={() => {
          void saveVersion(docId).then(async (created) => {
            setStatus(created ? v.versionSaved : v.versionExists);
            setSelectedId(null);
            await reload();
          });
        }}
      >
        {v.saveVersion}
      </button>
      <p role="status">{status}</p>
      {selected ? (
        <>
          <label>
            {v.version}
            <select
              className="select"
              value={selected.id}
              onChange={(event) => {
                setSelectedId(event.target.value);
              }}
            >
              {snapshots.map(({ id, creado, reason }) => (
                <option key={id} value={id}>
                  {`${format.format(creado)} · ${v.reasons[reason]}`}
                </option>
              ))}
            </select>
          </label>
          <h3>{v.changesSince}</h3>
          <DiffView from={selected.contenido} to={doc.contenido} />
          {!doc.enPapelera && selected.contentHash !== doc.contentHash && (
            <button
              type="button"
              className="button button-primary"
              onClick={() => void restore(selected)}
            >
              {v.restoreVersion}
            </button>
          )}
        </>
      ) : (
        <p>{v.noVersions}</p>
      )}
    </div>
  );
}
