import { type ReactNode, type SyntheticEvent, useId, useState } from 'react';
import { useI18n } from '../i18n';
import { useNavigationI18n } from '../i18n/navigation';
import { useVaultI18n } from '../i18n/vault';
import { closeDialog, type DialogRequest } from '../state/dialog';
import { conflictName, syncConflicts } from '../sync/state';
import { customThemes } from '../themes/library';
import type { DocumentId, DocumentSummary } from '../types';
import { acceptDeletion, moveDocument, purge, renameDocument, setDocumentTags } from './actions';
import { attempt } from './writes';
import { moveDocuments, renameFolder } from './bulk';
import { countDocuments } from './filters';
import { library } from './library';
import { cleanName, MAX_NAME } from './model';
import { selection } from './selection';

interface FormProps {
  label: string;
  initial: string;
  hint?: string;
  suggestions?: string[];
  required?: boolean;
  onSave: (value: string) => Promise<unknown>;
}

function TextForm({ label, initial, hint, suggestions = [], required = false, onSave }: FormProps) {
  const v = useVaultI18n();
  const t = useI18n();
  const id = useId();
  const [value, setValue] = useState(initial);
  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (required && !cleanName(value)) return;
    void onSave(value).then(closeDialog);
  };
  return (
    <form className="form" onSubmit={submit}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="input"
        autoFocus
        data-autofocus
        autoComplete="off"
        maxLength={MAX_NAME * 5}
        required={required}
        value={value}
        aria-describedby={hint ? `${id}-hint` : undefined}
        list={suggestions.length > 0 ? `${id}-list` : undefined}
        onFocus={(event) => {
          event.target.select();
        }}
        onChange={(event) => {
          setValue(event.target.value);
        }}
      />
      {hint && (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      )}
      <datalist id={`${id}-list`}>
        {suggestions.map((suggestion) => (
          <option key={suggestion} value={suggestion} />
        ))}
      </datalist>
      <div className="dialog-actions">
        <button type="button" className="button" onClick={closeDialog}>
          {t.cancel}
        </button>
        <button type="submit" className="button button-primary">
          {v.save}
        </button>
      </div>
    </form>
  );
}

interface ConfirmProps {
  children: ReactNode;
  confirm: string;
  /** Lo contrario de borrar: el foco empieza en confirmar. */
  safe?: boolean;
  onConfirm: () => Promise<unknown>;
}

const FOCUS = { autoFocus: true, 'data-autofocus': true };

function Confirm({ children, confirm, safe = false, onConfirm }: ConfirmProps) {
  const t = useI18n();
  return (
    <>
      {children}
      <div className="dialog-actions">
        {/* El foco empieza en la opción que no borra nada. */}
        <button type="button" className="button" {...(safe ? {} : FOCUS)} onClick={closeDialog}>
          {t.cancel}
        </button>
        <button
          type="button"
          className={`button ${safe ? 'button-primary' : 'button-danger'}`}
          {...(safe ? FOCUS : {})}
          onClick={() => {
            closeDialog();
            void onConfirm();
          }}
        >
          {confirm}
        </button>
      </div>
    </>
  );
}

function EmptyTrash() {
  const t = useI18n();
  const v = useVaultI18n();
  const { docs } = library.use();
  // Se borran los que había al abrir la ventana, que son los que se confirman.
  const [ids] = useState(() => docs.filter((doc) => doc.enPapelera).map(({ id }) => id));
  return (
    <Confirm confirm={t.emptyTrash} onConfirm={() => purge(ids)}>
      <p>{v.confirmEmptyTrash(ids.length)}</p>
      <p>{v.cannotUndo}</p>
    </Confirm>
  );
}

function MoveSelected({ docIds }: { docIds: readonly DocumentId[] }) {
  const v = useVaultI18n();
  const { docs } = library.use();
  return (
    <TextForm
      label={v.folder}
      initial=""
      hint={v.folderHint}
      suggestions={countDocuments(docs).folders.map(([folder]) => folder)}
      onSave={async (value) => {
        if (await moveDocuments(docIds, value)) selection.set(null);
      }}
    />
  );
}

function RenameFolder({ folder }: { folder: string }) {
  const v = useVaultI18n();
  return (
    <TextForm
      label={v.folder}
      initial={folder}
      hint={v.folderPathHint}
      required
      onSave={(value) => renameFolder(folder, value)}
    />
  );
}

function ForDocument({ name, doc }: { name: DialogRequest['name']; doc: DocumentSummary }) {
  const t = useI18n();
  const v = useVaultI18n();
  const { docs } = library.use();
  switch (name) {
    case 'rename':
      return (
        <TextForm
          label={v.name}
          initial={doc.nombre}
          required
          onSave={(value) => renameDocument(doc.id, value)}
        />
      );
    case 'move':
      return (
        <TextForm
          label={v.folder}
          initial={doc.carpeta}
          hint={v.folderHint}
          suggestions={countDocuments(docs).folders.map(([folder]) => folder)}
          onSave={(value) => moveDocument(doc.id, value)}
        />
      );
    case 'tags':
      return (
        <TextForm
          label={t.tags}
          initial={doc.etiquetas.join(', ')}
          hint={v.tagsHint}
          onSave={(value) => setDocumentTags(doc.id, value.split(','))}
        />
      );
    case 'purge':
      return (
        <Confirm confirm={t.deleteForever} onConfirm={() => purge([doc.id])}>
          <p>{v.confirmPurge(doc.nombre)}</p>
          <p>{v.cannotUndo}</p>
        </Confirm>
      );
    default:
      return null;
  }
}

function DeleteTheme({ id }: { id: string }) {
  const t = useI18n();
  const v = useVaultI18n();
  const { docs } = library.use();
  const theme = customThemes.use()?.find((other) => other.id === id);
  if (!theme) return <p>{v.themeGone}</p>;
  const used = docs.filter(({ temaId }) => temaId === id).length;
  const remove = async () => {
    await (await import('../themes/actions')).deleteTheme(id);
  };
  return (
    <Confirm confirm={t.deleteTheme} onConfirm={() => attempt(remove)}>
      <p>{v.confirmDeleteTheme(theme.nombre, used)}</p>
      <p>{v.cannotUndo}</p>
    </Confirm>
  );
}

/** El documento puede estar solo en Drive. */
function AcceptDeletion({ docId }: { docId: DocumentId }) {
  const t = useI18n();
  const v = useVaultI18n();
  const { docs } = library.use();
  const conflict = syncConflicts.use().find((other) => other.docId === docId);
  const name =
    docs.find(({ id }) => id === docId)?.nombre ?? (conflict && conflictName(conflict, docs));
  if (name === undefined) return <p>{v.documentGone}</p>;
  return (
    <Confirm confirm={t.acceptDeletion} onConfirm={() => acceptDeletion(docId)}>
      <p>{v.confirmAccept(name)}</p>
      <p>{v.cannotUndo}</p>
    </Confirm>
  );
}

function CreateLinked({ target }: { target: string }) {
  const n = useNavigationI18n();
  const create = async () => {
    await (await import('../navigation/follow')).createLinked(target);
  };
  return (
    <Confirm confirm={n.create} safe onConfirm={() => attempt(create)}>
      <p>{n.linkMissing(target)}</p>
    </Confirm>
  );
}

export default function DocumentForms({ request }: { request: DialogRequest }) {
  const { docs } = library.use();
  const v = useVaultI18n();
  if (request.name === 'moveSelected') return <MoveSelected docIds={request.docIds} />;
  if (request.name === 'renameFolder') return <RenameFolder folder={request.folder} />;
  if (request.name === 'emptyTrash') return <EmptyTrash />;
  if (request.name === 'createLinked') return <CreateLinked target={request.target} />;
  if (request.name === 'deleteTheme') return <DeleteTheme id={request.themeId} />;
  if (request.name === 'acceptDeletion') return <AcceptDeletion docId={request.docId} />;
  const doc = 'docId' in request ? docs.find(({ id }) => id === request.docId) : undefined;
  return doc ? <ForDocument name={request.name} doc={doc} /> : <p>{v.documentGone}</p>;
}
