import { FolderInput, Trash2, X } from 'lucide-react';
import { useI18n } from '../i18n';
import { useVaultI18n } from '../i18n/vault';
import { openDialog } from '../state/dialog';
import type { DocumentSummary } from '../types';
import { IconButton } from '../ui/IconButton';
import { ICON } from '../ui/icon';
import { trashDocuments } from './bulk';
import { selection } from './selection';

interface Props {
  /** Los de la lista, para elegirlos todos. */
  visible: readonly DocumentSummary[];
  docs: readonly DocumentSummary[];
  onNavigate: () => void;
}

export default function SelectionBar({ visible, docs, onNavigate }: Props) {
  const t = useI18n();
  const v = useVaultI18n();
  const selected = selection.use();
  // Alguno puede haberse borrado en otra pestaña.
  const ids = docs.filter(({ id, enPapelera }) => !enPapelera && selected?.has(id)).map(({ id }) => id);
  const none = ids.length === 0;
  return (
    <div className="selection-bar" role="group" aria-label={v.selection}>
      <p role="status">{v.selected(ids.length)}</p>
      <IconButton
        label={v.endSelection}
        onClick={() => {
          selection.set(null);
        }}
      >
        <X {...ICON.button} />
      </IconButton>
      <button
        type="button"
        className="button"
        onClick={() => {
          selection.set(new Set(visible.map(({ id }) => id)));
        }}
      >
        {v.selectAll}
      </button>
      <button
        type="button"
        className="button"
        disabled={none}
        aria-haspopup="dialog"
        onClick={() => {
          onNavigate();
          openDialog({ name: 'moveSelected', docIds: ids });
        }}
      >
        <FolderInput {...ICON.button} />
        {t.move}
      </button>
      <button
        type="button"
        className="button"
        disabled={none}
        onClick={() => {
          void trashDocuments(ids).then((done) => {
            if (done) selection.set(null);
          });
        }}
      >
        <Trash2 {...ICON.button} />
        {t.trash}
      </button>
    </div>
  );
}
