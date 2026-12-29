import { Palette } from 'lucide-react';
import { useState } from 'react';
import { DEFAULT_THEME } from '../documents/model';
import { session } from '../documents/session';
import { useI18n } from '../i18n';
import { useCurrentTheme } from '../themes/library';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { ICON } from '../ui/icon';
import { lazyComponent } from '../ui/lazy';

const ThemePicker = lazyComponent(() => import('../themes/ThemePicker'));

/** Plegada al empezar: el sitio es para los documentos, y las miniaturas piden todas las fuentes. */
export function ThemeSection({ onCustomize }: { onCustomize: () => void }) {
  const t = useI18n();
  const theme = useCurrentTheme(session.use().doc?.temaId ?? DEFAULT_THEME);
  const [open, setOpen] = useState(false);
  return (
    <details
      className="sidebar-themes"
      open={open}
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
      }}
    >
      <summary className="sidebar-item">
        <Palette {...ICON.button} />
        <span>{t.documentThemeName(theme?.nombre ?? '')}</span>
      </summary>
      {open && (
        <>
          <div className="theme-grid">
            <ErrorBoundary fallback={() => null}>
              <ThemePicker />
            </ErrorBoundary>
          </div>
          <button
            type="button"
            className="sidebar-item"
            aria-haspopup="dialog"
            onClick={onCustomize}
          >
            <span>{t.customizeTheme}</span>
          </button>
        </>
      )}
    </details>
  );
}
