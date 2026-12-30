import { type CSSProperties, useEffect, useLayoutEffect, useState } from 'react';
import { listenToDrops } from './documents/importing';
import { listenToPage, session, useReadOnly } from './documents/session';
import { EditorPane } from './editor/EditorPane';
import { Toolbar } from './editor/Toolbar';
import { useI18n } from './i18n';
import { onShortcut } from './navigation/shortcuts';
import { PropertiesRow } from './frontmatter/PropertiesRow';
import { PreviewPane } from './preview/PreviewPane';
import { DocumentBanner } from './shell/DocumentBanner';
import { Header } from './shell/Header';
import { Sidebar } from './shell/Sidebar';
import { StatusBar } from './shell/StatusBar';
import { closeDialog, dialog, openDialog } from './state/dialog';
import { usePreferences } from './state/preferences';
import { useDark } from './state/useDark';
import { useMediaQuery, WIDE_LAYOUT } from './state/useMediaQuery';
import { syncStatus } from './sync/state';
import { Dialog } from './ui/Dialog';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { ErrorNotice } from './ui/ErrorNotice';
import { lazyComponent } from './ui/lazy';
import { Notice } from './ui/Notice';

const AppDialog = lazyComponent(() => import('./shell/dialogs'));
const UpdateNotice = lazyComponent(() => import('./pwa/UpdateNotice'));
const SidePanel = lazyComponent(() => import('./navigation/SidePanel'));
const SplitHandle = lazyComponent(() => import('./shell/SplitHandle'));
const ReconnectNotice = lazyComponent(() => import('./sync/ReconnectNotice'));
const BackupReminder = lazyComponent(() => import('./backup/BackupReminder'));

export function App() {
  const t = useI18n();
  const { locale, viewMode, sidebarOpen, panelOpen, panelTab, split } = usePreferences();
  const wide = useMediaQuery(WIDE_LAYOUT);
  const dark = useDark();
  const [menuOpen, setMenuOpen] = useState(false);
  const request = dialog.use();
  const { doc } = session.use();
  const readOnly = useReadOnly();
  const sync = syncStatus.use();
  const title = doc?.nombre;

  // En una columna no cabe Dividido: se muestra el editor sin perder la preferencia.
  const mode = !wide && viewMode === 'split' ? 'editor' : viewMode;
  const sidebarVisible = wide && sidebarOpen;

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.lang = locale;
  }, [dark, locale]);

  useEffect(() => {
    document.title = title ? `${title} - ${t.appName}` : t.appName;
  }, [title, t]);

  // Antes de pintar: un atajo pulsado nada más verse la página no se puede perder.
  useLayoutEffect(() => {
    const stops = [listenToPage(), listenToDrops()];
    window.addEventListener('keydown', onShortcut);
    return () => {
      stops.forEach((stop) => {
        stop();
      });
      window.removeEventListener('keydown', onShortcut);
    };
  }, []);

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        {t.skipToContent}
      </a>
      <Header
        wide={wide}
        mode={mode}
        sidebarOpen={sidebarOpen}
        onOpenMenu={() => {
          setMenuOpen(true);
        }}
        onOpenSettings={() => {
          openDialog({ name: 'settings' });
        }}
      />
      <div className="workspace">
        {sidebarVisible && (
          <aside className="sidebar" aria-label={t.sidebar}>
            <Sidebar footer onNavigate={() => undefined} />
          </aside>
        )}
        <main id="main" className="main" tabIndex={-1}>
          <DocumentBanner />
          {/* En solo lectura, sus botones no tendrían efecto. */}
          {mode !== 'preview' && !readOnly && <Toolbar />}
          <PropertiesRow />
          <div
            className="panes"
            data-mode={mode}
            style={{ '--split': `${split}%` } as CSSProperties}
          >
            <EditorPane dark={dark} hidden={mode === 'preview'} />
            <PreviewPane hidden={mode === 'editor'} split={mode === 'split'} />
            {mode === 'split' && (
              <ErrorBoundary fallback={() => null}>
                <SplitHandle />
              </ErrorBoundary>
            )}
          </div>
        </main>
        {wide && panelOpen && (
          <aside className="side-panel" aria-label={panelTab === 'outline' ? t.panel : t.cheatSheet}>
            <ErrorBoundary
              fallback={(retry) => <ErrorNotice message={t.errorPanel} onRetry={retry} />}
            >
              <SidePanel />
            </ErrorBoundary>
          </aside>
        )}
      </div>
      <StatusBar showSave={!sidebarVisible} shortcuts={wide && doc !== null} />
      <div className="notices">
        <ErrorBoundary fallback={() => null}>
          <UpdateNotice />
        </ErrorBoundary>
        {doc && (
          <ErrorBoundary fallback={() => null}>
            <BackupReminder />
          </ErrorBoundary>
        )}
        {sync.kind === 'paused' && sync.reason === 'token-expired' && (
          <ErrorBoundary fallback={() => null}>
            <ReconnectNotice />
          </ErrorBoundary>
        )}
        <Notice />
      </div>
      {!wide && menuOpen && (
        <Dialog
          variant="drawer"
          title={t.appName}
          onClose={() => {
            setMenuOpen(false);
          }}
        >
          <Sidebar
            footer={false}
            onNavigate={() => {
              setMenuOpen(false);
            }}
          />
        </Dialog>
      )}
      {request && (
        <ErrorBoundary
          key={request.name}
          fallback={(retry) => (
            <Dialog title={t.appName} onClose={closeDialog}>
              <ErrorNotice message={t.errorDialog} onRetry={retry} />
            </Dialog>
          )}
        >
          <AppDialog request={request} />
        </ErrorBoundary>
      )}
    </div>
  );
}
