import { useEffect, useState } from 'react';
import { keepDeleted } from '../documents/actions';
import { DiffView } from '../documents/DiffView';
import { library } from '../documents/library';
import { getDocument } from '../documents/repository';
import { flush } from '../documents/session';
import { useI18n } from '../i18n';
import { useSyncI18n } from '../i18n/sync';
import { closeDialog, openDialog } from '../state/dialog';
import { usePreferences } from '../state/preferences';
import type { ConflictResolution, DocumentId, MarkdownDocument, SyncConflict } from '../types';
import { resolveConflict } from './resolve';
import { conflictName, syncConflicts } from './state';

function VersionConflict({ conflict }: { conflict: Extract<SyncConflict, { kind: 'version' }> }) {
  const s = useSyncI18n();
  const { locale } = usePreferences();
  const { docs } = library.use();
  const { docId, remote, contenido } = conflict;
  const [local, setLocal] = useState<MarkdownDocument | null>(null);
  // Se vuelve a leer si el documento cambia con la ventana abierta.
  useEffect(() => {
    let current = true;
    const load = async () => {
      await flush();
      const doc = await getDocument(docId);
      if (current && doc) setLocal(doc);
    };
    load().catch(() => undefined);
    return () => {
      current = false;
    };
  }, [docId, docs]);
  if (!local) return null;

  const date = (at: number) =>
    s.modified(
      new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(at),
    );
  const choose = (resolution: ConflictResolution) => () => {
    closeDialog();
    void resolveConflict(docId, resolution);
  };
  return (
    <div className="history">
      <p>{s.versionIntro}</p>
      <dl className="diagnostics">
        <div>
          <dt>{`${s.local}: ${local.nombre}`}</dt>
          <dd>{date(local.modificado)}</dd>
        </div>
        <div>
          <dt>{`${s.remote}: ${remote.meta.nombre}`}</dt>
          <dd>{date(remote.meta.modificado)}</dd>
        </div>
      </dl>
      <h3>{s.comparison}</h3>
      <DiffView from={local.contenido} to={contenido} />
      <div className="dialog-actions">
        <button type="button" className="button" onClick={choose('keep-local')}>
          {s.keepLocal}
        </button>
        <button type="button" className="button" onClick={choose('keep-remote')}>
          {s.keepRemote}
        </button>
        <button
          type="button"
          className="button button-primary"
          data-autofocus
          onClick={choose('duplicate')}
        >
          {s.duplicate}
        </button>
      </div>
    </div>
  );
}

function DeletionConflict({ docId, conflict }: { docId: DocumentId; conflict: SyncConflict | undefined }) {
  const t = useI18n();
  const s = useSyncI18n();
  const { docs } = library.use();
  const local = docs.find(({ id }) => id === docId);
  const name = local?.nombre ?? (conflict ? conflictName(conflict, docs) : '');
  return (
    <>
      <p>{s.deletionIntro(name)}</p>
      {!local && <p>{s.onlyInDrive}</p>}
      <div className="dialog-actions">
        <button
          type="button"
          className="button"
          onClick={() => {
            openDialog({ name: 'acceptDeletion', docId });
          }}
        >
          {t.acceptDeletion}
        </button>
        <button
          type="button"
          className="button button-primary"
          data-autofocus
          onClick={() => {
            closeDialog();
            void keepDeleted(docId);
          }}
        >
          {t.keep}
        </button>
      </div>
    </>
  );
}

export default function ConflictDialog({ docId }: { docId: DocumentId }) {
  const s = useSyncI18n();
  const conflict = syncConflicts.use().find((other) => other.docId === docId);
  const { conflicts } = library.use();
  if (conflict?.kind === 'version') return <VersionConflict conflict={conflict} />;
  if (conflict || conflicts.has(docId)) return <DeletionConflict docId={docId} conflict={conflict} />;
  return <p>{s.resolved}</p>;
}
