import {
  Archive,
  BookOpen,
  CalendarCheck,
  Cloud,
  CloudAlert,
  Command,
  Download,
  EyeOff,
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

/** Qué documentos se ven: todos, los de una carpeta, los favoritos o la papelera. */
function DocumentFilters({
  counts,
  onSearch,
}: {
  counts: ReturnType<typeof countDocuments>;
  onSearch: () => void;
}) {
  const t = useI18n();
  const active = filters.use();
  const { folder } = active;
  // La carpeta elegida puede haberse quedado sin documentos.
  const folders: [string, number][] =
    folder === null || counts.folders.some(([name]) => name === folder)
      ? counts.folders
      : [...counts.folders, [folder, 0]];
  return (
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
      <IconButton label={t.searchAll} aria-haspopup="dialog" onClick={onSearch}>
        <Search {...ICON.button} />
      </IconButton>
    </div>
  );
}

function TagCloud({ tags }: { tags: ReturnType<typeof countDocuments>['tags'] }) {
  const t = useI18n();
  const active = filters.use();
  if (tags.length === 0) return null;
  return (
    <ul className="tag-cloud" aria-label={t.tags}>
      {tags.map(([tag, count]) => {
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
  );
}

/** Lo que no son documentos. En escritorio, casi todo está ya en la cabecera y en las barras. */
function AppLinks({ all, open }: { all: boolean; open: (name: PageDialog) => () => void }) {
  const t = useI18n();
  const settings = { name: 'settings', label: t.settingsAndSync, short: t.settings, Icon: Settings } as const;
  const backup = { name: 'backup', label: t.backup, short: t.short.backup, Icon: Archive } as const;
  const today = { name: 'today', label: t.today, short: t.today, Icon: CalendarCheck } as const;
  const links = all
    ? [
        { name: 'commands', label: t.commands, short: t.commands, Icon: Command } as const,
        { name: 'headings', label: t.outline, short: t.short.outline, Icon: TableOfContents } as const,
        { name: 'cheatSheet', label: t.cheatSheet, short: t.short.cheatSheet, Icon: BookOpen } as const,
        { name: 'present', label: t.present, short: t.present, Icon: Presentation } as const,
        { name: 'cover', label: t.coverReview, short: t.coverReview, Icon: EyeOff } as const,
        { name: 'export', label: t.exportAndShare, short: t.export, Icon: Download } as const,
        today,
        settings,
        backup,
      ]
    : [today, settings, backup];
  return (
    <section className="sidebar-app" aria-labelledby="sidebar-app">
      <h2 id="sidebar-app" className="visually-hidden">
        {t.application}
      </h2>
      <ul>
        {links.map(({ name, label, short, Icon }) => (
          <li key={name}>
            <button
              type="button"
              className="sidebar-item"
              aria-haspopup="dialog"
              aria-label={label}
              onClick={open(name)}
            >
              <Icon {...ICON.button} />
              <span>{all ? short : label}</span>
            </button>
          </li>
        ))}
      </ul>
      <DriveStatus onOpen={open('settings')} />
    </section>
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
  const inTrash = active.scope === 'trash';

  const open = (name: PageDialog) => () => {
    onNavigate();
    openDialog({ name });
  };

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
          <DocumentFilters counts={counts} onSearch={open('search')} />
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
              root={active.folder}
              flat={inTrash}
              onNavigate={onNavigate}
            />
          )}
          {choosing && !inTrash && (
            <ErrorBoundary fallback={() => null}>
              <SelectionBar visible={visible} docs={docs} onNavigate={onNavigate} />
            </ErrorBoundary>
          )}
          <TagCloud tags={counts.tags} />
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
      <AppLinks all={!footer} open={open} />
      {footer && <SaveStatus />}
    </div>
  );
}
