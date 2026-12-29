import { useLayoutEffect, useState } from 'react';
import { EditorPane } from './editor/EditorPane';
import { Toolbar } from './editor/Toolbar';
import { useI18n } from './i18n';
import { PreviewPane } from './preview/PreviewPane';
import { AppDialog, type DialogName } from './shell/dialogs';
import { Header } from './shell/Header';
import { Sidebar } from './shell/Sidebar';
import { StatusBar } from './shell/StatusBar';
import { usePreferences } from './state/preferences';
import { PREFERS_DARK, useMediaQuery, WIDE_LAYOUT } from './state/useMediaQuery';
import { Dialog } from './ui/Dialog';
import { Notice } from './ui/Notice';

export function App() {
  const t = useI18n();
  const { theme, locale, viewMode, sidebarOpen } = usePreferences();
  const wide = useMediaQuery(WIDE_LAYOUT);
  const systemDark = useMediaQuery(PREFERS_DARK);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dialog, setDialog] = useState<DialogName | null>(null);

  const dark = theme === 'dark' || (theme === 'system' && systemDark);
  // En una columna no cabe Dividido: se muestra el editor sin perder la preferencia.
  const mode = !wide && viewMode === 'split' ? 'editor' : viewMode;

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.lang = locale;
  }, [dark, locale]);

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
          setDialog('settings');
        }}
      />
      <div className="workspace">
        {wide && sidebarOpen && (
          <aside className="sidebar" aria-label={t.sidebar}>
            <Sidebar onOpen={setDialog} />
          </aside>
        )}
        <main id="main" className="main" tabIndex={-1}>
          {mode !== 'preview' && <Toolbar />}
          <div className="panes" data-mode={mode}>
            <EditorPane dark={dark} hidden={mode === 'preview'} />
            <PreviewPane dark={dark} hidden={mode === 'editor'} split={mode === 'split'} />
          </div>
        </main>
      </div>
      <StatusBar />
      <Notice />
      {!wide && menuOpen && (
        <Dialog
          variant="drawer"
          title={t.sidebar}
          onClose={() => {
            setMenuOpen(false);
          }}
        >
          <Sidebar
            onOpen={(name) => {
              setMenuOpen(false);
              setDialog(name);
            }}
          />
        </Dialog>
      )}
      {dialog && (
        <AppDialog
          name={dialog}
          onClose={() => {
            setDialog(null);
          }}
        />
      )}
    </div>
  );
}
