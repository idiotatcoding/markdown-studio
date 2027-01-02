import { createDocument, duplicateDocument, restoreDocument, saveNow, saveVersion, setFavorite, trashDocument } from '../documents/actions';
import { filters } from '../documents/filters';
import { openGuide } from '../documents/guide';
import { importFromPicker } from '../documents/importing';
import { session, useReadOnly } from '../documents/session';
import { getEditor } from '../editor/activeEditor';
import type { TemplateId } from '../editor/templates';
import { copyFormatted } from '../export/copy';
import { linkAt } from '../editor/wikiLinks';
import { findFrontmatter } from '../frontmatter/block';
import { showProperties } from '../frontmatter/propertiesPanel';
import { type Dictionary, setLocale, useI18n } from '../i18n';
import { type NavigationDictionary, useNavigationI18n } from '../i18n/navigation';
import { type ReviewDictionary, useReviewI18n } from '../i18n/review';
import { type ShareDictionary, useShareI18n } from '../i18n/share';
import { type StudioDictionary, useStudioI18n } from '../i18n/studio';
import { useVaultI18n, type VaultDictionary } from '../i18n/vault';
import { type DocumentDialog, openDialog, type PageDialog } from '../state/dialog';
import { getDraftText } from '../state/draft';
import { notify } from '../state/notice';
import { setPreferences, usePreferences } from '../state/preferences';
import { useMediaQuery, WIDE_LAYOUT } from '../state/useMediaQuery';
import { syncStatus } from '../sync/state';
import type { DocumentSummary, Preferences, ViewMode } from '../types';
import { followLink } from './follow';
import type { Option } from './matching';
import { toggleCheatSheet, toggleOutline } from './panel';
import { Picker } from './Picker';
import { showView, toggleView } from './shortcuts';
import { shortcut } from '../ui/keys';

interface Context {
  t: Dictionary;
  n: NavigationDictionary;
  v: VaultDictionary;
  s: StudioDictionary;
  link: ShareDictionary;
  cards: ReviewDictionary;
  preferences: Preferences;
  /** null si el navegador no permite guardar. */
  doc: DocumentSummary | null;
  readOnly: boolean;
  wide: boolean;
  drive: boolean;
}

const page = (label: string, name: PageDialog, keys?: string): Option => ({
  label,
  ...(keys ? { keys: shortcut(keys) } : {}),
  run: () => {
    openDialog({ name });
  },
});

/** Tiene que llamarse dentro del clic o de la tecla: si no, el navegador lo impide. */
function pickFiles(directory: boolean): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.multiple = true;
  input.accept = '.md,.markdown';
  input.webkitdirectory = directory;
  input.addEventListener('change', () => void importFromPicker([...(input.files ?? [])]));
  input.click();
}

async function findInDocument(): Promise<void> {
  const { view } = getEditor();
  if (!view) return;
  if (view.dom.closest('[hidden]')) setPreferences({ viewMode: 'editor' });
  const { openSearchPanel } = await import('../editor/searchTools');
  openSearchPanel(view);
}

function views({ t, n, wide }: Context): Option[] {
  const view = (label: string, mode: ViewMode, keys: string): Option => ({
    label: n.viewAs(label),
    keys: shortcut(keys),
    run: () => {
      showView(mode);
    },
  });
  return [
    view(t.viewEditor, 'editor', '1'),
    view(t.viewPreview, 'preview', '2'),
    ...(wide ? [view(t.viewSplit, 'split', '3')] : []),
    { label: n.toggleView, keys: shortcut('E'), run: toggleView },
  ];
}

function preferences({ t, n, wide, preferences: current }: Context): Option[] {
  const set = (label: string, patch: Partial<Preferences>): Option => ({
    label,
    run: () => {
      setPreferences(patch);
    },
  });
  const { sidebarOpen, panelOpen, panelTab, formatted, focusMode, typewriterMode, locale } = current;
  const outline = panelOpen && panelTab === 'outline';
  return [
    ...(wide
      ? [
          set(sidebarOpen ? t.hideSidebar : t.showSidebar, { sidebarOpen: !sidebarOpen }),
          { label: outline ? n.hidePanel : n.showPanel, run: toggleOutline },
        ]
      : []),
    set(t.toolbar.formatted, { formatted: !formatted }),
    set(t.toolbar.focusMode, { focusMode: !focusMode }),
    set(t.toolbar.typewriterMode, { typewriterMode: !typewriterMode }),
    set(n.themeAs(t.themeLight), { theme: 'light' }),
    set(n.themeAs(t.themeDark), { theme: 'dark' }),
    set(n.themeAs(t.themeSystem), { theme: 'system' }),
    { label: n.otherLanguage, run: () => setLocale(locale === 'es' ? 'en' : 'es') },
  ];
}

const create = (
  { n }: Context,
  label: string,
  kind: Parameters<typeof createDocument>[0],
): Option => ({
  label: n.newFrom(label),
  run: () => createDocument(kind, filters.get().folder ?? ''),
});

function library(context: Context): Option[] {
  const { t } = context;
  return [
    page(t.openDocument, 'documents', 'P'),
    page(t.searchAll, 'search', 'Shift+F'),
    create(context, t.blank, 'blank'),
    page(t.fromTemplate, 'templates'),
    {
      label: t.importFiles,
      run: () => {
        pickFiles(false);
      },
    },
    {
      label: t.importFolder,
      run: () => {
        pickFiles(true);
      },
    },
  ];
}

function current({ t, n, v }: Context, doc: DocumentSummary, readOnly: boolean): Option[] {
  const { id, favorito, enPapelera } = doc;
  const ask = (label: string, name: DocumentDialog): Option => ({
    label,
    detail: doc.nombre,
    run: () => {
      openDialog({ name, docId: id });
    },
  });
  const act = (label: string, run: () => unknown): Option => ({ label, detail: doc.nombre, run });
  if (enPapelera) {
    return [
      act(t.restore, () => restoreDocument(id)),
      ask(t.history, 'history'),
      ask(t.deleteForever, 'purge'),
    ];
  }
  return [
    ask(t.rename, 'rename'),
    act(t.duplicate, () => duplicateDocument(id)),
    ask(t.move, 'move'),
    ask(t.tags, 'tags'),
    act(favorito ? t.removeFavorite : t.addFavorite, () => setFavorite(id, !favorito)),
    ask(t.history, 'history'),
    act(v.saveVersion, async () => {
      notify((await saveVersion(id)) ? v.versionSaved : v.versionExists);
    }),
    act(t.moveToTrash, () => trashDocument(id)),
    page(t.backlinks, 'backlinks'),
    {
      label: n.followLink,
      run: () => {
        const { view } = getEditor();
        const target = view && linkAt(view.state, view.state.selection.main.head);
        if (target) void followLink(target);
        else notify(n.noLinkHere);
      },
    },
    ...(readOnly
      ? []
      : [
          {
            label: findFrontmatter(getDraftText()) ? n.properties : n.addProperties,
            run: () => {
              showProperties(doc.nombre);
            },
          },
        ]),
  ];
}

function commands(context: Context): Option[] {
  const { t, n, v, s, link, cards, doc, readOnly, drive } = context;
  return [
    ...(doc ? library(context) : []),
    page(t.outline, 'headings', 'O'),
    page(t.present, 'present'),
    page(cards.reviewCards, 'review'),
    page(t.coverReview, 'cover'),
    page(t.today, 'today'),
    page(cards.exam, 'exam'),
    page(t.exportAndShare, 'export'),
    page(link.linkTitle, 'link'),
    { label: t.cheatSheet, run: toggleCheatSheet },
    { label: n.findInDocument, keys: shortcut('F'), run: findInDocument },
    ...(doc ? [{ label: n.saveNow, keys: shortcut('S'), run: saveNow }] : []),
    ...views(context),
    ...(doc ? current(context, doc, readOnly) : []),
    ...preferences(context),
    {
      label: s.copyFormatted,
      run: () => {
        copyFormatted().then(
          (missing) => {
            notify(missing > 0 ? `${s.copied} ${s.missingImages(missing)}` : s.copied);
          },
          () => {
            notify(t.copyFailed);
          },
        );
      },
    },
    ...(drive
      ? [
          {
            label: n.syncNow,
            run: async () => {
              await (await import('../sync/controller')).syncNow();
            },
          },
        ]
      : []),
    page(t.settings, 'settings'),
    page(t.backup, 'backup'),
    page(t.customizeTheme, 'themes'),
    page(t.diagnostics, 'diagnostics'),
    ...(doc ? [{ label: v.guide, run: openGuide }] : []),
    page(t.accessibility, 'accessibility'),
    page(t.about, 'about'),
    // Al final: son muchas y, sin escribir nada, taparían lo demás.
    ...(doc
      ? (Object.keys(t.templates) as TemplateId[]).map((id) => create(context, t.templates[id], id))
      : []),
  ];
}

export default function CommandPicker() {
  const n = useNavigationI18n();
  const options = commands({
    t: useI18n(),
    n,
    v: useVaultI18n(),
    s: useStudioI18n(),
    link: useShareI18n(),
    cards: useReviewI18n(),
    preferences: usePreferences(),
    doc: session.use().doc,
    readOnly: useReadOnly(),
    wide: useMediaQuery(WIDE_LAYOUT),
    drive: syncStatus.use().kind !== 'disconnected',
  });
  return (
    <Picker
      label={n.searchCommands}
      options={options}
      empty={n.noCommands}
      noMatch={n.noCommands}
    />
  );
}
