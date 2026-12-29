import {
  ArchiveRestore,
  ChevronDown,
  ChevronRight,
  Copy,
  Ellipsis,
  FilePlus,
  FileText,
  FolderInput,
  FolderSearch,
  History,
  ListChecks,
  PenLine,
  Square,
  SquareCheck,
  Star,
  StarOff,
  Tag,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  createDocument,
  duplicateDocument,
  restoreDocument,
  setFavorite,
  trashDocument,
} from '../documents/actions';
import { filters } from '../documents/filters';
import { selection, toggleSelected } from '../documents/selection';
import { openDocument } from '../documents/session';
import { type Row, sortDocuments, treeRows } from '../documents/tree';
import { type Dictionary, useI18n } from '../i18n';
import { type DocumentDialog, openDialog } from '../state/dialog';
import { getPreferences, setPreferences, usePreferences } from '../state/preferences';
import { syncConflicts } from '../sync/state';
import type { DocumentSummary } from '../types';
import { IconButton } from '../ui/IconButton';
import { ICON } from '../ui/icon';
import { Menu, type MenuItem } from '../ui/Menu';

const ROW_HEIGHT = 44;
const OVERSCAN = 8;
const VIRTUALIZE_FROM = 100;
/** En una barra estrecha, más sangría no dejaría sitio al nombre. */
const MAX_INDENT = 6;

const indent = (depth: number) => ({ paddingLeft: Math.min(depth, MAX_INDENT) * 14 });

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

interface Place {
  depth: number;
  position: number;
  total: number;
  onNavigate: () => void;
}

interface DocumentRowProps extends Place {
  doc: DocumentSummary;
  current: boolean;
  /** En un árbol, la carpeta ya se ve encima. */
  showFolder: boolean;
  /** null si no se están eligiendo documentos. */
  selected: boolean | null;
  /** Explicación para lectores de pantalla; vacía si no hay conflicto. */
  conflict: string;
}

const DocumentRow = memo(function DocumentRow({
  doc,
  current,
  showFolder,
  selected,
  conflict,
  depth,
  position,
  total,
  onNavigate,
}: DocumentRowProps) {
  const t = useI18n();
  const choosing = selected !== null;
  const Icon = conflict ? TriangleAlert : FileText;
  const Box = selected ? SquareCheck : Square;
  return (
    <li
      className={current ? 'doc-row sidebar-current' : 'doc-row'}
      style={indent(depth)}
      aria-setsize={total}
      aria-posinset={position}
    >
      <button
        type="button"
        className="sidebar-item"
        role={choosing ? 'checkbox' : undefined}
        aria-checked={selected ?? undefined}
        aria-current={current || undefined}
        title={doc.carpeta ? `${doc.carpeta}/${doc.nombre}` : doc.nombre}
        onClick={() => {
          if (choosing) {
            toggleSelected([doc.id]);
            return;
          }
          void openDocument(doc.id).then((opened) => {
            if (opened) onNavigate();
          });
        }}
      >
        {choosing ? <Box {...ICON.button} /> : <Icon {...ICON.button} />}
        <span className="doc-name">
          <span>{doc.nombre}</span>
          {showFolder && doc.carpeta && <small>{doc.carpeta}</small>}
        </span>
        {conflict && <span className="visually-hidden">{conflict}</span>}
        {doc.favorito && (
          <>
            <Star {...ICON.chip} className="doc-star" />
            <span className="visually-hidden">{t.favorite}</span>
          </>
        )}
      </button>
      {!choosing && (
        <Menu
          label={t.actionsFor(doc.nombre)}
          className="icon-button"
          items={menuItems(doc, t, onNavigate)}
        >
          <Ellipsis {...ICON.button} />
        </Menu>
      )}
    </li>
  );
});

function setFolderOpen(path: string, open: boolean): void {
  const others = getPreferences().closedFolders.filter((other) => other !== path);
  setPreferences({ closedFolders: open ? others : [...others, path] });
}

interface FolderRowProps extends Place {
  folder: Extract<Row, { kind: 'folder' }>;
  /** Plegada y con el documento abierto dentro. */
  current: boolean;
  choosing: boolean;
}

function FolderRow({
  folder: { path, name, docs, open },
  current,
  choosing,
  depth,
  position,
  total,
  onNavigate,
}: FolderRowProps) {
  const t = useI18n();
  const Chevron = open ? ChevronDown : ChevronRight;
  const items: MenuItem[] = [
    {
      label: t.newInFolder,
      icon: FilePlus,
      onSelect: () => {
        setFolderOpen(path, true);
        void createDocument('blank', path).then(onNavigate);
      },
    },
    {
      label: t.renameFolder,
      icon: PenLine,
      onSelect: () => {
        onNavigate();
        openDialog({ name: 'renameFolder', folder: path });
      },
    },
    {
      label: t.onlyFolder,
      icon: FolderSearch,
      onSelect: () => {
        filters.set({ ...filters.get(), folder: path });
      },
    },
  ];
  return (
    <li
      className={current ? 'doc-row sidebar-current' : 'doc-row'}
      style={indent(depth)}
      aria-setsize={total}
      aria-posinset={position}
    >
      <button
        type="button"
        className="sidebar-item"
        aria-expanded={open}
        title={path}
        onClick={() => {
          setFolderOpen(path, !open);
        }}
      >
        <Chevron {...ICON.button} />
        <span>{t.count(name, docs.length)}</span>
      </button>
      {choosing ? (
        <IconButton
          label={t.selectFolder(name)}
          onClick={() => {
            toggleSelected(docs.map(({ id }) => id));
          }}
        >
          <ListChecks {...ICON.button} />
        </IconButton>
      ) : (
        <Menu label={t.actionsFor(path)} className="icon-button" items={items}>
          <Ellipsis {...ICON.button} />
        </Menu>
      )}
    </li>
  );
}

interface Props {
  docs: DocumentSummary[];
  currentId: string | undefined;
  conflicts: ReadonlySet<string>;
  /** Carpeta que se está viendo, o null si se ven todas. */
  root: string | null;
  /** Sin árbol: en la papelera no hay carpetas que ordenar. */
  flat: boolean;
  onNavigate: () => void;
}

/** Con muchos documentos solo se montan las filas visibles. Todas miden lo mismo. */
export function DocumentList({ docs, currentId, conflicts, root, flat, onNavigate }: Props) {
  const t = useI18n();
  const { order, folderTree, closedFolders } = usePreferences();
  const chosen = selection.use();
  const selected = flat ? null : chosen;
  const tree = folderTree && !flat;
  const rows = useMemo((): Row[] => {
    const sorted = sortDocuments(docs, order);
    return tree
      ? treeRows(sorted, closedFolders, root)
      : sorted.map((doc) => ({ kind: 'document', doc, depth: 0 }));
  }, [docs, order, tree, closedFolders, root]);
  const list = useRef<HTMLDivElement>(null);
  const unresolved = syncConflicts.use();
  const conflictOf = (id: string) => {
    if (conflicts.has(id)) return t.deletionConflict;
    return unresolved.some(({ docId }) => docId === id) ? t.syncConflict : '';
  };
  const [view, setView] = useState({ top: 0, height: 0 });
  const virtual = rows.length > VIRTUALIZE_FROM;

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
  const lastStart = Math.max(0, rows.length - Math.ceil(view.height / ROW_HEIGHT));
  const first = Math.min(lastStart, view.top / ROW_HEIGHT);
  const start = virtual ? Math.max(0, first - OVERSCAN) : 0;
  const end = virtual
    ? Math.min(rows.length, first + Math.ceil(view.height / ROW_HEIGHT) + OVERSCAN)
    : rows.length;

  return (
    <div ref={list} className="doc-list">
      {/* Alto fijo: si dependiera de las filas, al cambiarlas el navegador movería el scroll. */}
      <ul
        aria-label={t.documents}
        style={{ height: rows.length * ROW_HEIGHT, paddingTop: start * ROW_HEIGHT }}
      >
        {rows.slice(start, end).map((row, index) => {
          const place = {
            depth: row.depth,
            position: start + index + 1,
            total: rows.length,
            onNavigate,
          };
          if (row.kind === 'folder') {
            return (
              <FolderRow
                key={`folder:${row.path}`}
                folder={row}
                current={!row.open && row.docs.some(({ id }) => id === currentId)}
                choosing={selected !== null}
                {...place}
              />
            );
          }
          const { doc } = row;
          return (
            <DocumentRow
              key={doc.id}
              doc={doc}
              current={doc.id === currentId}
              showFolder={!tree}
              selected={selected && selected.has(doc.id)}
              conflict={conflictOf(doc.id)}
              {...place}
            />
          );
        })}
      </ul>
    </div>
  );
}
