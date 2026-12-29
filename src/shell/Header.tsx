import { Download, Menu, PanelLeftClose, PanelLeftOpen, Settings } from 'lucide-react';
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
        <div className="brand">
          <h1>{t.appName}</h1>
          <p>{t.appSubtitle}</p>
        </div>
      </div>
      <ViewModeControl mode={mode} allowSplit={wide} />
      {wide && (
        <div className="header-end">
          <DocumentThemeSelect />
          <ThemeSelect />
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
