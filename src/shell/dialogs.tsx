import { useI18n } from '../i18n';
import { useReviewI18n } from '../i18n/review';
import { useShareI18n } from '../i18n/share';
import { Dialog } from '../ui/Dialog';
import { type ComponentType } from 'react';
import { closeDialog, openDialog, type DialogRequest } from '../state/dialog';
import { lazyComponent } from '../ui/lazy';
import './dialogs.css';

const Presentation = lazyComponent(() => import('../present/Presentation'));
const Review = lazyComponent(() => import('../review/Review'));
const Cover = lazyComponent(() => import('../review/Cover'));
const ConflictDialog = lazyComponent(() => import('../sync/ConflictDialog'));
const DocumentForms = lazyComponent(() => import('../documents/DocumentForms'));
const HistoryDialog = lazyComponent(() => import('../documents/HistoryDialog'));
const ReceivedDialog = lazyComponent(() => import('../share/ReceivedDialog'));
const ImportReportView = lazyComponent(() => import('../documents/ImportReportView'));

const PAGES: Partial<Record<DialogRequest['name'], ComponentType>> = {
  settings: lazyComponent(() => import('./SettingsDialog')),
  accessibility: lazyComponent(() => import('./AccessibilityDialog')),
  about: lazyComponent(() => import('./AboutDialog')),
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
  cheatSheet: lazyComponent(() => import('../navigation/CheatSheet')),
  exam: lazyComponent(() => import('../review/Exam')),
  today: lazyComponent(() => import('../review/Today')),
  link: lazyComponent(() => import('../share/LinkDialog')),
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
  if (request.name === 'received') return <ReceivedDialog shared={request.shared} copy={request.copy} />;
  const Page = PAGES[request.name];
  return Page ? <Page /> : <DocumentForms request={request} />;
}

export default function AppDialog({ request }: { request: DialogRequest }) {
  const t = useI18n();
  const { linkTitle, receivedTitle } = useShareI18n();
  const { exam } = useReviewI18n();
  // Ocupan toda la pantalla: no llevan el marco de las ventanas.
  if (request.name === 'reviewCards') {
    return (
      <Review
        target={request.target}
        onClose={() => {
          openDialog({ name: 'today' });
        }}
      />
    );
  }
  const { name } = request;
  if (name === 'present') return <Presentation />;
  if (name === 'review') return <Review />;
  if (name === 'cover') return <Cover />;
  const titles: Record<Exclude<DialogRequest['name'], 'present' | 'review' | 'cover' | 'reviewCards'>, string> = {
    settings: t.settings,
    accessibility: t.accessibility,
    about: t.about,
    search: t.searchAll,
    backup: t.backup,
    diagnostics: t.diagnostics,
    themes: t.customizeTheme,
    export: t.exportAndShare,
    commands: t.commands,
    documents: t.openDocument,
    headings: t.outline,
    templates: t.fromTemplate,
    backlinks: t.backlinks,
    cheatSheet: t.cheatSheet,
    createLinked: t.createDocument,
    rename: t.rename,
    move: t.move,
    moveSelected: t.move,
    renameFolder: t.renameFolder,
    tags: t.tags,
    history: t.history,
    purge: t.deleteForever,
    acceptDeletion: t.acceptDeletion,
    conflict: t.syncConflict,
    emptyTrash: t.emptyTrash,
    deleteTheme: t.deleteTheme,
    importReport: t.importReport,
    today: t.today,
    exam,
    link: linkTitle,
    received: receivedTitle,
  };
  return (
    <Dialog
      title={titles[name]}
      variant={PICKERS.includes(name) ? 'picker' : WIDE.includes(name) ? 'wide' : 'modal'}
      alert={ALERTS.includes(name)}
      described={ALERTS.includes(name) || name === 'received'}
      onClose={closeDialog}
    >
      <Content request={request} />
    </Dialog>
  );
}
