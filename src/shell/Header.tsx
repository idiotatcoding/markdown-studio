import { Download, EyeOff, Menu, PanelLeftClose, PanelLeftOpen, Presentation, Settings } from 'lucide-react';
import { session } from '../documents/session';
import { useI18n } from '../i18n';
import { openDialog } from '../state/dialog';
import { setPreferences } from '../state/preferences';
import type { ViewMode } from '../types';
import { IconButton } from '../ui/IconButton';
import { ICON } from '../ui/icon';
import { DocumentThemeSelect, ThemeSelect } from './PreferenceSelects';
import { ViewModeControl } from './ViewModeControl';

interface Props {
  wide: boolean;
  mode: ViewMode;
  sidebarOpen: boolean;
  onOpenMenu: () => void;
  onOpenSettings: () => void;
}

/** El documento abierto. Al pulsarlo se cambia su nombre. */
function DocumentTitle() {
  const t = useI18n();
  const { doc } = session.use();
  if (!doc) {
    return (
      <div className="brand">
        <h1>{t.appName}</h1>
        <p>{t.appSubtitle}</p>
      </div>
    );
  }
  const { id, nombre, carpeta, enPapelera } = doc;
  const name = (
    <>
      <span>{nombre}</span>
      {carpeta && <small>{carpeta}</small>}
    </>
  );
  return (
    <h1 className="brand">
      {enPapelera ? (
        <span className="doc-title">{name}</span>
      ) : (
        <button
          type="button"
          className="doc-title"
          title={t.rename}
          aria-haspopup="dialog"
          onClick={() => {
            openDialog({ name: 'rename', docId: id });
          }}
        >
          {name}
        </button>
      )}
    </h1>
  );
}

export function Header({ wide, mode, sidebarOpen, onOpenMenu, onOpenSettings }: Props) {
  const t = useI18n();
  const SidebarIcon = sidebarOpen ? PanelLeftClose : PanelLeftOpen;
  return (
    <header className="header">
      <div className="header-start">
        {!wide && (
          <IconButton label={t.openMenu} aria-haspopup="dialog" onClick={onOpenMenu}>
            <Menu {...ICON.header} />
          </IconButton>
        )}
        <span className="logo" aria-hidden="true">
          M
        </span>
        <DocumentTitle />
      </div>
      <ViewModeControl mode={mode} allowSplit={wide} />
      {wide && (
        <div className="header-end">
          <DocumentThemeSelect />
          <ThemeSelect />
          <IconButton
            label={t.present}
            aria-haspopup="dialog"
            onClick={() => {
              openDialog({ name: 'present' });
            }}
          >
            <Presentation {...ICON.header} />
          </IconButton>
          <IconButton
            label={t.coverReview}
            aria-haspopup="dialog"
            onClick={() => {
              openDialog({ name: 'cover' });
            }}
          >
            <EyeOff {...ICON.header} />
          </IconButton>
          <button
            type="button"
            className="button export-button"
            aria-haspopup="dialog"
            aria-label={t.export}
            title={t.export}
            onClick={() => {
              openDialog({ name: 'export' });
            }}
          >
            <Download {...ICON.button} />
            <span>{t.export}</span>
          </button>
          <IconButton label={t.settings} aria-haspopup="dialog" onClick={onOpenSettings}>
            <Settings {...ICON.header} />
          </IconButton>
          <IconButton
            label={sidebarOpen ? t.hideSidebar : t.showSidebar}
            onClick={() => {
              setPreferences({ sidebarOpen: !sidebarOpen });
            }}
          >
            <SidebarIcon {...ICON.header} />
          </IconButton>
        </div>
      )}
    </header>
  );
}
