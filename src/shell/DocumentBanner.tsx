import { CircleAlert } from 'lucide-react';
import { keepDeleted, restoreDocument } from '../documents/actions';
import { library } from '../documents/library';
import { retrySave, saveState, session } from '../documents/session';
import { useI18n } from '../i18n';
import { openDialog } from '../state/dialog';
import { syncConflicts } from '../sync/state';
import { getDraftText } from '../state/draft';
import { downloadMarkdown } from '../ui/download';
import { ICON } from '../ui/icon';

interface Action {
  label: string;
  run: () => void;
}

/** Aviso sobre el documento abierto, con lo que se puede hacer. Solo el más importante. */
export function DocumentBanner() {
  const t = useI18n();
  const { doc } = session.use();
  const { kind } = saveState.use();
  const { status, conflicts } = library.use();
  const unresolved = syncConflicts.use();

  const download: Action = {
    label: t.downloadText,
    run: () => {
      downloadMarkdown(getDraftText(), doc?.nombre ?? t.untitled);
    },
  };
  const retry: Action = { label: t.retry, run: () => void retrySave() };

  let message: string;
  let actions: Action[];
  if (kind === 'read-only') {
    message = t.bannerReadOnly;
    actions = [download, retry];
  } else if (kind === 'error') {
    message = t.bannerError;
    actions = [download, retry];
  } else if (!doc) {
    if (status !== 'unavailable') return null;
    message = t.bannerMemory;
    actions = [download];
  } else if (conflicts.has(doc.id)) {
    message = t.bannerConflict;
    actions = [
      { label: t.keep, run: () => void keepDeleted(doc.id) },
      {
        label: t.acceptDeletion,
        run: () => {
          openDialog({ name: 'acceptDeletion', docId: doc.id });
        },
      },
    ];
  } else if (unresolved.some(({ kind, docId }) => kind === 'version' && docId === doc.id)) {
    message = t.bannerVersions;
    actions = [
      {
        label: t.resolve,
        run: () => {
          openDialog({ name: 'conflict', docId: doc.id });
        },
      },
    ];
  } else if (doc.enPapelera) {
    message = t.bannerTrashed;
    actions = [
      { label: t.restore, run: () => void restoreDocument(doc.id) },
      {
        label: t.deleteForever,
        run: () => {
          openDialog({ name: 'purge', docId: doc.id });
        },
      },
    ];
  } else return null;

  return (
    <div className="banner" role="alert">
      <CircleAlert {...ICON.header} />
      <p>{message}</p>
      {actions.map(({ label, run }) => (
        <button key={label} type="button" className="button" onClick={run}>
          {label}
        </button>
      ))}
    </div>
  );
}
