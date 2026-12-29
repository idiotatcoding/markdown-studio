import {
  ArchiveRestore,
  Copy,
  Ellipsis,
  FileText,
  FolderInput,
  History,
  PenLine,
  Star,
  StarOff,
  Tag,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { memo, useLayoutEffect, useRef, useState } from 'react';
import {
  duplicateDocument,
  restoreDocument,
  setFavorite,
  trashDocument,
} from '../documents/actions';
import { openDocument } from '../documents/session';
import { type Dictionary, useI18n } from '../i18n';
import { type DocumentDialog, openDialog } from '../state/dialog';
import { syncConflicts } from '../sync/state';
import type { DocumentSummary } from '../types';
import { ICON } from '../ui/icon';
import { Menu, type MenuItem } from '../ui/Menu';

const ROW_HEIGHT = 44;
const OVERSCAN = 8;
const VIRTUALIZE_FROM = 100;

function menuItems(doc: DocumentSummary, t: Dictionary, onNavigate: () => void): MenuItem[] {
  const ask = (name: DocumentDialog) => () => {
    onNavigate();
    openDialog({ name, docId: doc.id });
  };
  const history = { label: t.history, icon: History, onSelect: ask('history') };
  if (doc.enPapelera) {
    return [
      { label: t.restore, icon: ArchiveRestore, onSelect: () => void restoreDocument(doc.id) },
      history,
      { label: t.deleteForever, icon: Trash2, onSelect: ask('purge') },
    ];
  }
  return [
    { label: t.rename, icon: PenLine, onSelect: ask('rename') },
    { label: t.duplicate, icon: Copy, onSelect: () => void duplicateDocument(doc.id) },
    { label: t.move, icon: FolderInput, onSelect: ask('move') },
    { label: t.tags, icon: Tag, onSelect: ask('tags') },
    {
      label: doc.favorito ? t.removeFavorite : t.addFavorite,
      icon: doc.favorito ? StarOff : Star,
      onSelect: () => void setFavorite(doc.id, !doc.favorito),
    },
    history,
    { label: t.moveToTrash, icon: Trash2, onSelect: () => void trashDocument(doc.id) },
  ];
}

interface RowProps {
  doc: DocumentSummary;
  current: boolean;
  /** Explicación para lectores de pantalla; vacía si no hay conflicto. */
  conflict: string;
  position: number;
  total: number;
  onNavigate: () => void;
}

const Row = memo(function Row({ doc, current, conflict, position, total, onNavigate }: RowProps) {
  const t = useI18n();
  return (
    <li
      className={current ? 'doc-row sidebar-current' : 'doc-row'}
      aria-setsize={total}
      aria-posinset={position}
    >
      <button
        type="button"
        className="sidebar-item"
        aria-current={current || undefined}
        title={doc.carpeta ? `${doc.carpeta}/${doc.nombre}` : doc.nombre}
        onClick={() => {
          void openDocument(doc.id).then((opened) => {
            if (opened) onNavigate();
          });
        }}
      >
        {conflict ? <TriangleAlert {...ICON.button} /> : <FileText {...ICON.button} />}
        <span className="doc-name">
          <span>{doc.nombre}</span>
          {doc.carpeta && <small>{doc.carpeta}</small>}
        </span>
        {conflict && <span className="visually-hidden">{conflict}</span>}
        {doc.favorito && (
          <>
            <Star {...ICON.chip} className="doc-star" />
            <span className="visually-hidden">{t.favorite}</span>
          </>
        )}
      </button>
      <Menu
        label={t.actionsFor(doc.nombre)}
        className="icon-button"
        items={menuItems(doc, t, onNavigate)}
      >
        <Ellipsis {...ICON.button} />
      </Menu>
    </li>
  );
});

interface Props {
  docs: DocumentSummary[];
  currentId: string | undefined;
  conflicts: ReadonlySet<string>;
  onNavigate: () => void;
}

/** Con muchos documentos solo se montan las filas visibles. Todas miden lo mismo. */
export function DocumentList({ docs, currentId, conflicts, onNavigate }: Props) {
  const t = useI18n();
  const list = useRef<HTMLDivElement>(null);
  const unresolved = syncConflicts.use();
  const conflictOf = (id: string) => {
    if (conflicts.has(id)) return t.deletionConflict;
    return unresolved.some(({ docId }) => docId === id) ? t.syncConflict : '';
  };
  const [view, setView] = useState({ top: 0, height: 0 });
  const virtual = docs.length > VIRTUALIZE_FROM;

  useLayoutEffect(() => {
    const element = list.current;
    if (!element || !virtual) return;
    const measure = () => {
      // Por filas enteras: el resto del desplazamiento no necesita otro render.
      const top = Math.floor(element.scrollTop / ROW_HEIGHT) * ROW_HEIGHT;
      const height = element.clientHeight;
      setView((previous) =>
        previous.top === top && previous.height === height ? previous : { top, height },
      );
    };
    // Con el tabulador pulsado, el foco avanza más deprisa que los eventos de desplazamiento.
    const follow = (event: FocusEvent) => {
      const row = (event.target as Element).closest('[aria-posinset]');
      if (row) {
        const top = (Number(row.getAttribute('aria-posinset')) - 1) * ROW_HEIGHT;
        setView({ top, height: element.clientHeight });
      }
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(element);
    element.addEventListener('scroll', measure, { passive: true });
    element.addEventListener('focusin', follow);
    return () => {
      resize.disconnect();
      element.removeEventListener('scroll', measure);
      element.removeEventListener('focusin', follow);
    };
  }, [virtual]);

  // Al filtrar, la lista puede quedar más corta que el desplazamiento anterior.
  const lastStart = Math.max(0, docs.length - Math.ceil(view.height / ROW_HEIGHT));
  const first = Math.min(lastStart, view.top / ROW_HEIGHT);
  const start = virtual ? Math.max(0, first - OVERSCAN) : 0;
  const end = virtual
    ? Math.min(docs.length, first + Math.ceil(view.height / ROW_HEIGHT) + OVERSCAN)
    : docs.length;

  return (
    <div ref={list} className="doc-list">
      {/* Alto fijo: si dependiera de las filas, al cambiarlas el navegador movería el scroll. */}
      <ul
        aria-label={t.documents}
        style={{ height: docs.length * ROW_HEIGHT, paddingTop: start * ROW_HEIGHT }}
      >
        {docs.slice(start, end).map((doc, index) => (
          <Row
            key={doc.id}
            doc={doc}
            current={doc.id === currentId}
            conflict={conflictOf(doc.id)}
            position={start + index + 1}
            total={docs.length}
            onNavigate={onNavigate}
          />
        ))}
      </ul>
    </div>
  );
}
