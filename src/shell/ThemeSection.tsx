import { Palette } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DEFAULT_THEME } from '../documents/model';
import { session } from '../documents/session';
import { useI18n } from '../i18n';
import { useCurrentTheme } from '../themes/library';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { ICON } from '../ui/icon';
import { lazyComponent } from '../ui/lazy';

const ThemePicker = lazyComponent(() => import('../themes/ThemePicker'));

/** Con menos altura, las miniaturas dejarían sin sitio a la lista de documentos. */
const TALL = '(min-height: 900px)';

/** Las miniaturas piden las fuentes de todos los temas: al arrancar, primero el documento. */
const THUMBNAILS_DELAY = 1500;

export function ThemeSection({ onCustomize }: { onCustomize: () => void }) {
  const t = useI18n();
  const theme = useCurrentTheme(session.use().doc?.temaId ?? DEFAULT_THEME);
  const [open, setOpen] = useState(() => matchMedia(TALL).matches);
  const [started, setStarted] = useState(!open);
  useEffect(() => {
    if (started) return;
    const timer = setTimeout(() => {
      setStarted(true);
    }, THUMBNAILS_DELAY);
    return () => {
      clearTimeout(timer);
    };
  }, [started]);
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
              {started && <ThemePicker />}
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
