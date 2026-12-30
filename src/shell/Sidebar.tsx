import {
  Archive,
  BookOpen,
  Cloud,
  CloudAlert,
  Command,
  Download,
  FilterX,
  Presentation,
  Search,
  Settings,
  TableOfContents,
  Trash2,
} from 'lucide-react';
import { useMemo } from 'react';
import {
  countDocuments,
  clearFilters,
  type Filters,
  filterDocuments,
  filters,
  isFiltered,
} from '../documents/filters';
import { library } from '../documents/library';
import { selection } from '../documents/selection';
import { session } from '../documents/session';
import { useI18n } from '../i18n';
import { openDialog, type PageDialog } from '../state/dialog';
import { syncConflicts, syncStatus } from '../sync/state';
import { IconButton } from '../ui/IconButton';
import { ICON } from '../ui/icon';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { lazyComponent } from '../ui/lazy';
import { DocumentList } from './DocumentList';
import { NewMenu } from './NewMenu';
import { SaveStatus } from './SaveStatus';
import { ThemeSection } from './ThemeSection';

const ListOptions = lazyComponent(() => import('./ListOptions'));
const SelectionBar = lazyComponent(() => import('../documents/SelectionBar'));

const FOLDER = 'folder:';

function parseScope(value: string): Pick<Filters, 'scope' | 'folder'> {
  if (value.startsWith(FOLDER)) return { scope: 'all', folder: value.slice(FOLDER.length) };
  return { scope: value as Filters['scope'], folder: null };
}

/** Solo con la sincronización activada. Los detalles están en los ajustes. */
function DriveStatus({ onOpen }: { onOpen: () => void }) {
  const t = useI18n();
  const { kind } = syncStatus.use();
  const { length } = syncConflicts.use();
  if (kind === 'disconnected') return null;
  const attention = length > 0 || kind === 'paused' || kind === 'error';
  const Icon = attention ? CloudAlert : Cloud;
  return (
    <button type="button" className="sidebar-item" aria-haspopup="dialog" onClick={onOpen}>
      <Icon {...ICON.button} />
      {/* Sin anunciar cada sincronización: es automática. */}
      <span>{length > 0 ? t.driveConflicts(length) : t.drive[kind]}</span>
    </button>
  );
}

/** `onNavigate` se llama al abrir un documento o una ventana, para cerrar el menú en móvil. */
export function Sidebar({ onNavigate, footer }: { onNavigate: () => void; footer: boolean }) {
  const t = useI18n();
  const { status, docs, conflicts } = library.use();
  const active = filters.use();
  const { doc: current } = session.use();
  const choosing = selection.use() !== null;
  const counts = useMemo(() => countDocuments(docs), [docs]);
  const visible = useMemo(() => filterDocuments(docs, active), [docs, active]);
  const { folder } = active;
  // La carpeta elegida puede haberse quedado sin documentos.
  const folders: [string, number][] =
    folder === null || counts.folders.some(([name]) => name === folder)
      ? counts.folders
      : [...counts.folders, [folder, 0]];
  const inTrash = active.scope === 'trash';

  const open = (name: PageDialog) => () => {
    onNavigate();
    openDialog({ name });
  };
  const links = [
    // En escritorio están en la cabecera y en la barra inferior.
    ...(footer
      ? []
      : ([
          { name: 'commands', label: t.commands, Icon: Command },
          { name: 'headings', label: t.outline, Icon: TableOfContents },
          { name: 'cheatSheet', label: t.cheatSheet, Icon: BookOpen },
          { name: 'present', label: t.present, Icon: Presentation },
          { name: 'export', label: t.exportAndShare, Icon: Download },
        ] as const)),
    { name: 'settings', label: t.settingsAndSync, Icon: Settings },
    { name: 'backup', label: t.backup, Icon: Archive },
  ] as const;

  return (
    <div className="sidebar-content">
      {status !== 'unavailable' && (
        <section className="sidebar-documents" aria-labelledby="sidebar-documents">
          <h2 id="sidebar-documents" className="visually-hidden">
            {t.documents}
          </h2>
          <div className="sidebar-new">
            <NewMenu onNavigate={onNavigate} />
            <ErrorBoundary fallback={() => null}>
              <ListOptions folders={counts.folders.map(([name]) => name)} />
            </ErrorBoundary>
          </div>
          <div className="sidebar-filters">
            <select
              className="select"
              aria-label={t.showDocuments}
              value={folder === null ? active.scope : FOLDER + folder}
              onChange={(event) => {
                filters.set({ ...active, ...parseScope(event.target.value) });
              }}
            >
              <option value="all">{t.count(t.all, counts.all)}</option>
              <option value="favorites">{t.count(t.favorites, counts.favorites)}</option>
              <option value="trash">{t.count(t.trash, counts.trash)}</option>
              {folders.length > 0 && (
                <optgroup label={t.folders}>
                  {folders.map(([name, count]) => (
                    <option key={name} value={FOLDER + name}>
                      {t.count(name, count)}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            {isFiltered(active) && (
              <IconButton
                label={t.clearFilters}
                onClick={() => {
                  clearFilters();
                }}
              >
                <FilterX {...ICON.button} />
              </IconButton>
            )}
            <IconButton label={t.searchAll} aria-haspopup="dialog" onClick={open('search')}>
              <Search {...ICON.button} />
            </IconButton>
          </div>
          {inTrash && counts.trash > 0 && (
            <button
              type="button"
              className="button"
              onClick={() => {
                onNavigate();
                openDialog({ name: 'emptyTrash' });
              }}
            >
              {t.emptyTrash}
            </button>
          )}
          {status === 'ready' && visible.length === 0 ? (
            <p className="doc-list doc-list-empty">
              {inTrash ? t.trashEmpty : counts.all === 0 ? t.noDocumentsYet : t.noDocuments}
            </p>
          ) : (
            <DocumentList
              docs={visible}
              currentId={current?.id}
              conflicts={conflicts}
              root={folder}
              flat={inTrash}
              onNavigate={onNavigate}
            />
          )}
          {choosing && !inTrash && (
            <ErrorBoundary fallback={() => null}>
              <SelectionBar visible={visible} docs={docs} onNavigate={onNavigate} />
            </ErrorBoundary>
          )}
          {counts.tags.length > 0 && (
            <ul className="tag-cloud" aria-label={t.tags}>
              {counts.tags.map(([tag, count]) => {
                const pressed = active.tags.includes(tag);
                return (
                  <li key={tag}>
                    <button
                      type="button"
                      className="chip"
                      aria-pressed={pressed}
                      onClick={() => {
                        filters.set({
                          ...active,
                          tags: pressed
                            ? active.tags.filter((other) => other !== tag)
                            : [...active.tags, tag],
                        });
                      }}
                    >
                      {t.count(tag, count)}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {/* Vacía no hace falta: sigue en el selector. */}
          {(inTrash || counts.trash > 0) && (
            <button
              type="button"
              className="sidebar-item"
              aria-pressed={inTrash}
              onClick={() => {
                filters.set({ ...active, scope: inTrash ? 'all' : 'trash', folder: null });
              }}
            >
              <Trash2 {...ICON.button} />
              <span>{t.count(t.trash, counts.trash)}</span>
            </button>
          )}
        </section>
      )}
      <ThemeSection onCustomize={open('themes')} />
      <section className="sidebar-app" aria-labelledby="sidebar-app">
        <h2 id="sidebar-app" className="visually-hidden">
          {t.application}
        </h2>
        <ul>
          {links.map(({ name, label, Icon }) => (
            <li key={name}>
              <button
                type="button"
                className="sidebar-item"
                aria-haspopup="dialog"
                onClick={open(name)}
              >
                <Icon {...ICON.button} />
                <span>{label}</span>
              </button>
            </li>
          ))}
        </ul>
        <DriveStatus onOpen={open('settings')} />
      </section>
      {footer && <SaveStatus />}
    </div>
  );
}
