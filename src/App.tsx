import { useEffect, useLayoutEffect, useState } from 'react';
import { saveNow } from './documents/actions';
import { listenToDrops } from './documents/importing';
import { listenToPage, session, useReadOnly } from './documents/session';
import { EditorPane } from './editor/EditorPane';
import { Toolbar } from './editor/Toolbar';
import { useI18n } from './i18n';
import { PreviewPane } from './preview/PreviewPane';
import { AppDialog } from './shell/dialogs';
import { DocumentBanner } from './shell/DocumentBanner';
import { Header } from './shell/Header';
import { Sidebar } from './shell/Sidebar';
import { StatusBar } from './shell/StatusBar';
import { dialog, openDialog } from './state/dialog';
import { usePreferences } from './state/preferences';
import { PREFERS_DARK, useMediaQuery, WIDE_LAYOUT } from './state/useMediaQuery';
import { Dialog } from './ui/Dialog';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { lazyComponent } from './ui/lazy';
import { Notice } from './ui/Notice';

const UpdateNotice = lazyComponent(() => import('./pwa/UpdateNotice'));
const BackupReminder = lazyComponent(() => import('./backup/BackupReminder'));

function onShortcut(event: KeyboardEvent): void {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
  const key = event.key.toLowerCase();
  if (key === 's' && !event.shiftKey) {
    event.preventDefault(); // El navegador guardaría la página.
    void saveNow();
  } else if (key === 'f' && event.shiftKey && session.get().doc) {
    event.preventDefault();
    openDialog({ name: 'search' });
  }
}

export function App() {
  const t = useI18n();
  const { theme, locale, viewMode, sidebarOpen } = usePreferences();
  const wide = useMediaQuery(WIDE_LAYOUT);
  const systemDark = useMediaQuery(PREFERS_DARK);
  const [menuOpen, setMenuOpen] = useState(false);
  const request = dialog.use();
  const { doc } = session.use();
  const readOnly = useReadOnly();
  const title = doc?.nombre;

  const dark = theme === 'dark' || (theme === 'system' && systemDark);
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

  useEffect(() => {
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
          <div className="panes" data-mode={mode}>
            <EditorPane dark={dark} hidden={mode === 'preview'} />
            <PreviewPane hidden={mode === 'editor'} split={mode === 'split'} />
          </div>
        </main>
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
        <Notice />
      </div>
      {!wide && menuOpen && (
        <Dialog
          variant="drawer"
          title={t.sidebar}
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
      {request && <AppDialog key={request.name} request={request} />}
    </div>
  );
}
