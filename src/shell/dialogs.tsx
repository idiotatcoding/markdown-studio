import { version } from '../../package.json';
import { useI18n } from '../i18n';
import { Dialog } from '../ui/Dialog';
import { type ComponentType } from 'react';
import { closeDialog, type DialogRequest, openDialog } from '../state/dialog';
import { setPreferences, usePreferences } from '../state/preferences';
import { shortcut } from '../navigation/shortcuts';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { lazyComponent } from '../ui/lazy';
import { LocaleSelect, ThemeSelect } from './PreferenceSelects';

const ReminderSettings = lazyComponent(() => import('../backup/ReminderSettings'));
const ConflictDialog = lazyComponent(() => import('../sync/ConflictDialog'));
const DocumentForms = lazyComponent(() => import('../documents/DocumentForms'));
const HistoryDialog = lazyComponent(() => import('../documents/HistoryDialog'));
const SyncSettings = lazyComponent(() => import('../sync/SyncSettings'));
const ImportReportView = lazyComponent(() => import('../documents/ImportReportView'));

/** Se consultan poco: aquí no quitan sitio a los documentos en la barra lateral. */
const MORE = ['diagnostics', 'accessibility', 'about'] as const;

function SettingsContent() {
  const t = useI18n();
  const { spellcheck } = usePreferences();
  return (
    <>
      <div className="fields">
        <label htmlFor="settings-theme">{t.appTheme}</label>
        <ThemeSelect id="settings-theme" />
        <label htmlFor="settings-locale">{t.language}</label>
        <LocaleSelect id="settings-locale" />
        <label htmlFor="settings-spellcheck">{t.spellcheck}</label>
        <input
          id="settings-spellcheck"
          type="checkbox"
          checked={spellcheck}
          onChange={(event) => {
            setPreferences({ spellcheck: event.target.checked });
          }}
        />
      </div>
      {/* Aparte: si no se puede descargar, el resto de los ajustes sigue. */}
      <ErrorBoundary fallback={() => null}>
        <ReminderSettings />
      </ErrorBoundary>
      <ErrorBoundary fallback={() => null}>
        <SyncSettings />
      </ErrorBoundary>
      <div className="settings-more">
        {MORE.map((name) => (
          <button
            key={name}
            type="button"
            className="button"
            aria-haspopup="dialog"
            onClick={() => {
              openDialog({ name });
            }}
          >
            {t[name]}
          </button>
        ))}
      </div>
    </>
  );
}

function AccessibilityContent() {
  const t = useI18n();
  return (
    <>
      <h3>{t.a11yKeyboard}</h3>
      <ul>
        <li>{t.a11yTab}</li>
        <li>{t.a11yToolbar}</li>
        <li>{t.a11ySlash}</li>
        <li>{t.a11yArrows}</li>
        <li>{t.a11yMenu}</li>
        <li>{t.a11yShortcuts(shortcut)}</li>
        <li>{t.a11yViews(shortcut)}</li>
        <li>{t.a11yLinks(shortcut)}</li>
        <li>{t.a11yEscape}</li>
      </ul>
      <h3>{t.a11yDisplay}</h3>
      <ul>
        <li>{t.a11yMotion}</li>
        <li>{t.a11yTheme}</li>
      </ul>
    </>
  );
}

function AboutContent() {
  const t = useI18n();
  return (
    <>
      <p>{t.aboutVersion(version)}</p>
      <p>{t.aboutPrivacy}</p>
      <p>{t.aboutLicense}</p>
    </>
  );
}

const PAGES: Partial<Record<DialogRequest['name'], ComponentType>> = {
  settings: SettingsContent,
  accessibility: AccessibilityContent,
  about: AboutContent,
  search: lazyComponent(() => import('../search/SearchDialog')),
  backup: lazyComponent(() => import('../backup/BackupDialog')),
  diagnostics: lazyComponent(() => import('./DiagnosticsDialog')),
  themes: lazyComponent(() => import('../themes/ThemeEditor')),
  export: lazyComponent(() => import('../export/ExportDialog')),
  commands: lazyComponent(() => import('../navigation/CommandPicker')),
  documents: lazyComponent(() => import('../navigation/DocumentPicker')),
  headings: lazyComponent(() => import('../navigation/HeadingPicker')),
  templates: lazyComponent(() => import('../navigation/TemplatePicker')),
  backlinks: lazyComponent(() => import('../navigation/Backlinks')),
};

const ALERTS: readonly DialogRequest['name'][] = [
  'purge',
  'emptyTrash',
  'acceptDeletion',
  'deleteTheme',
];
const PICKERS: readonly DialogRequest['name'][] = [
  'commands',
  'documents',
  'headings',
  'templates',
];
const WIDE: readonly DialogRequest['name'][] = ['search', 'history', 'themes', 'conflict'];

function Content({ request }: { request: DialogRequest }) {
  if (request.name === 'history') return <HistoryDialog docId={request.docId} />;
  if (request.name === 'conflict') return <ConflictDialog docId={request.docId} />;
  if (request.name === 'importReport') return <ImportReportView report={request.report} />;
  const Page = PAGES[request.name];
  return Page ? <Page /> : <DocumentForms request={request} />;
}

export function AppDialog({ request }: { request: DialogRequest }) {
  const t = useI18n();
  const { name } = request;
  const titles: Record<DialogRequest['name'], string> = {
    settings: t.settings,
    accessibility: t.accessibility,
    about: t.about,
    search: t.searchAll,
    backup: t.backup,
    diagnostics: t.diagnostics,
    themes: t.customizeTheme,
    export: t.export,
    commands: t.commands,
    documents: t.openDocument,
    headings: t.outline,
    templates: t.fromTemplate,
    backlinks: t.backlinks,
    createLinked: t.createDocument,
    rename: t.rename,
    move: t.move,
    tags: t.tags,
    history: t.history,
    purge: t.deleteForever,
    acceptDeletion: t.acceptDeletion,
    conflict: t.syncConflict,
    emptyTrash: t.emptyTrash,
    deleteTheme: t.deleteTheme,
    importReport: t.importReport,
  };
  return (
    <Dialog
      title={titles[name]}
      variant={PICKERS.includes(name) ? 'picker' : WIDE.includes(name) ? 'wide' : 'modal'}
      alert={ALERTS.includes(name)}
      onClose={closeDialog}
    >
      <Content request={request} />
    </Dialog>
  );
}
